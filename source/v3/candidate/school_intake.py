"""Private school-paper intake for the candidate runtime's existing dispatcher."""

import hashlib
import hmac
import json
import re
import secrets
import struct
import time
import unicodedata
import zlib
from urllib.parse import parse_qs, quote, unquote_to_bytes, urlsplit

MAX_UPLOAD = 4 * 1024 * 1024
MIME_EXTENSIONS = {
    "application/pdf": (".pdf",),
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
}
ROUTE = re.compile(
    r"/api/v1/learners/([A-Za-z0-9_-]{1,128})/school-intakes"
    r"(?:/(intake_[a-f0-9]{32})(?:/(retry|cancel|attachment))?)?"
)
KEY = re.compile(r"[A-Za-z0-9_.:-]{1,128}")
ID = re.compile(r"intake_[a-f0-9]{32}")
PAPER_CURSOR = re.compile(r"p1\.(intake_[a-f0-9]{32})\.[a-f0-9]{64}")
PAPER_INDEX = "school_intake_filed_paper"
FIELDS = (
    "id, learner_id, status, revision, attempt, filename, mime, size, "
    "created_at, updated_at, reason_code, paper_id"
)
CANCELLABLE = {"received", "needs_info", "failed"}
REASONS = {"unreadable", "missing_pages", "processing_error", "other"}
SCHEMA = (
    """CREATE TABLE school_intakes (
       id TEXT PRIMARY KEY, learner_id TEXT NOT NULL REFERENCES learners(id),
       uploader_id TEXT NOT NULL REFERENCES users(id),
       status TEXT NOT NULL CHECK(status IN ('received','processing','needs_info','filed','failed','cancelled')),
       revision INTEGER NOT NULL CHECK(revision >= 1),
       attempt INTEGER NOT NULL CHECK(attempt >= 1),
       filename TEXT NOT NULL,
       mime TEXT NOT NULL CHECK(mime IN ('application/pdf','image/jpeg','image/png')),
       size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 4194304),
       sha256 TEXT NOT NULL CHECK(length(sha256) = 64),
       attachment BLOB NOT NULL CHECK(typeof(attachment) = 'blob' AND length(attachment) = size),
       created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
       reason_code TEXT CHECK(reason_code IN ('unreadable','missing_pages','processing_error','other')),
       paper_id TEXT,
       CHECK((status = 'filed') = (paper_id IS NOT NULL)),
       CHECK((status IN ('needs_info','failed')) = (reason_code IS NOT NULL)),
       UNIQUE(learner_id, id))""",
    """CREATE INDEX school_intake_list ON school_intakes(learner_id, created_at DESC, id DESC)""",
    """CREATE TABLE school_intake_keys (
       learner_id TEXT NOT NULL, idem_key TEXT NOT NULL,
       request_hash TEXT NOT NULL, intake_id TEXT NOT NULL,
       PRIMARY KEY(learner_id, idem_key),
       FOREIGN KEY(learner_id, intake_id) REFERENCES school_intakes(learner_id, id))""",
    """CREATE TABLE school_intake_events (
       intake_id TEXT NOT NULL REFERENCES school_intakes(id),
       revision INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES users(id),
       from_status TEXT, to_status TEXT NOT NULL, at INTEGER NOT NULL,
       reason_code TEXT, paper_id TEXT,
       PRIMARY KEY(intake_id, revision))""",
)


class IntakeError(Exception):
    def __init__(self, status, code):
        super().__init__(code)
        self.status, self.code = status, code


def check(condition, status, code):
    if not condition:
        raise IntakeError(status, code)


def migrate(db):
    """Run once per startup on the normal runtime DB connection, outside a transaction."""
    if db.in_transaction or not db.execute("PRAGMA foreign_keys").fetchone()[0]:
        raise RuntimeError("school intake migration requires idle connection with foreign keys")
    db.execute("BEGIN IMMEDIATE")
    try:
        db.execute("CREATE TABLE IF NOT EXISTS school_intake_schema (version INTEGER PRIMARY KEY)")
        versions = [row[0] for row in db.execute("SELECT version FROM school_intake_schema")]
        if not versions:
            for statement in SCHEMA:
                db.execute(statement)
            db.execute("INSERT INTO school_intake_schema VALUES (1)")
        elif versions != [1]:
            raise RuntimeError("unsupported school intake schema")
        required = {"school_intakes", "school_intake_keys", "school_intake_events"}
        present = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not required <= present:
            raise RuntimeError("incomplete school intake schema")
        db.execute(f"""CREATE INDEX IF NOT EXISTS {PAPER_INDEX}
            ON school_intakes(learner_id,paper_id,created_at DESC,id DESC)
            WHERE status='filed'""")
        if db.execute("SELECT 1 FROM sqlite_master WHERE type='index' AND name=? "
                      "AND tbl_name='school_intakes'", (PAPER_INDEX,)).fetchone() is None:
            raise RuntimeError("incomplete school intake paper index")
        db.commit()
    except BaseException:
        db.rollback()
        raise


def safe_filename(header, mime):
    check(header and len(header) <= 1500 and header.isascii(), 422, "invalid_filename")
    check(not re.search(r"%(?![0-9a-fA-F]{2})", header), 422, "invalid_filename")
    try:
        name = unicodedata.normalize("NFC", unquote_to_bytes(header).decode("utf-8"))
    except UnicodeError:
        raise IntakeError(422, "invalid_filename") from None
    check(
        1 <= len(name.encode("utf-8")) <= 240
        and name == name.strip()
        and not name.startswith(".")
        and not any(c in '/\\:<>"|?*' or unicodedata.category(c).startswith("C") for c in name),
        422, "invalid_filename",
    )
    stem = name.split(".", 1)[0].rstrip().upper()
    check(not re.fullmatch(r"CON|PRN|AUX|NUL|(?:COM|LPT)[0-9¹²³]", stem),
          422, "invalid_filename")
    check(name.lower().endswith(MIME_EXTENSIONS[mime]), 422, "extension_mismatch")
    return name


def valid_png(data):
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        return False
    pos = 8
    image_data = False
    while pos + 12 <= len(data):
        length, kind = struct.unpack_from(">I4s", data, pos)
        end = pos + 8 + length
        if end + 4 > len(data):
            return False
        if zlib.crc32(memoryview(data)[pos + 4:end]) != struct.unpack_from(">I", data, end)[0]:
            return False
        if pos == 8:
            if kind != b"IHDR" or length != 13:
                return False
            width, height = struct.unpack_from(">II", data, pos + 8)
            if not (width and height):
                return False
        elif kind == b"IHDR":
            return False
        if kind == b"IDAT" and length:
            image_data = True
        if kind == b"IEND":
            return length == 0 and image_data and end + 4 == len(data)
        pos = end + 4
    return False


def valid_jpeg(data):
    if not data.startswith(b"\xff\xd8") or not data.endswith(b"\xff\xd9"):
        return False
    pos = 2
    frame = False
    while pos + 3 < len(data) and data[pos] == 255:
        while pos < len(data) and data[pos] == 255:
            pos += 1
        if pos + 2 >= len(data):
            return False
        marker = data[pos]
        length = struct.unpack_from(">H", data, pos + 1)[0]
        if length < 2 or pos + 1 + length > len(data) - 2:
            return False
        if marker in {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7,
                      0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}:
            if length < 8:
                return False
            height, width = struct.unpack_from(">HH", data, pos + 4)
            frame = bool(height and width)
        if marker == 0xDA:
            return frame and length >= 6 and pos + 1 + length < len(data) - 2
        pos += 1 + length
    return False


def validate_file(mime, data):
    check(len(data) <= MAX_UPLOAD, 413, "school_intake_too_large")
    if mime == "application/pdf":
        valid = bool(re.match(rb"%PDF-[12]\.\d[\r\n]", data)) and data.rstrip().endswith(b"%%EOF")
    else:
        valid = valid_png(data) if mime == "image/png" else valid_jpeg(data)
    check(valid, 422, "invalid_file_content")


def entry(db, learner_id, intake_id):
    row = db.execute(
        f"SELECT {FIELDS} FROM school_intakes WHERE learner_id=? AND id=?",
        (learner_id, intake_id),
    ).fetchone()
    check(row is not None, 404, "not_found")
    return dict(row)


def paper_exists(db, learner_id, paper_id):
    row = db.execute("SELECT payload FROM learning_workspaces WHERE learner_id=?",
                     (learner_id,)).fetchone()
    papers = json.loads(row["payload"]).get("papers", []) if row else []
    return any(isinstance(paper, dict) and paper.get("id") == paper_id for paper in papers)


def paper_cursor(cursor_key, learner_id, paper_id, intake_id):
    scope = json.dumps([learner_id, paper_id, intake_id], ensure_ascii=False,
                       separators=(",", ":")).encode("utf-8")
    signature = hmac.digest(cursor_key, b"school-intake-paper-page:v1:" + scope, "sha256")
    return f"p1.{intake_id}.{signature.hex()}"


def list_entries(db, learner_id, cursor=None, *, paper_id=None, cursor_key=None):
    predicates = ["learner_id=?"]
    params = [learner_id]
    if paper_id is not None:
        check(paper_exists(db, learner_id, paper_id), 404, "not_found")
        predicates.extend(["status='filed'", "paper_id=?"])
        params.append(paper_id)
    if cursor is not None:
        intake_id = cursor
        if paper_id is not None:
            match = PAPER_CURSOR.fullmatch(cursor)
            check(match is not None or ID.fullmatch(cursor), 422, "invalid_cursor")
            check(match is not None, 404, "not_found")
            intake_id = match[1]
            expected = paper_cursor(cursor_key, learner_id, paper_id, intake_id)
            check(hmac.compare_digest(cursor, expected), 404, "not_found")
        else:
            check(not PAPER_CURSOR.fullmatch(cursor), 404, "not_found")
            check(ID.fullmatch(cursor), 422, "invalid_cursor")
        previous = entry(db, learner_id, intake_id)
        if paper_id is not None:
            check(previous["status"] == "filed" and previous["paper_id"] == paper_id,
                  404, "not_found")
        predicates.append("(created_at,id) < (?,?)")
        params.extend((previous["created_at"], intake_id))
    rows = db.execute(
        f"SELECT {FIELDS} FROM school_intakes WHERE {' AND '.join(predicates)} "
        "ORDER BY created_at DESC, id DESC LIMIT 51", params,
    ).fetchall()
    next_cursor = rows[49]["id"] if len(rows) > 50 else None
    if next_cursor is not None and paper_id is not None:
        next_cursor = paper_cursor(cursor_key, learner_id, paper_id, next_cursor)
    return {"intakes": [dict(row) for row in rows[:50]], "next_cursor": next_cursor}


def list_query(path):
    # The inherited parser drops blank values. A blank filter must never turn
    # the paper attachment lookup into a list of all the learner's intakes.
    query = parse_qs(urlsplit(path).query, keep_blank_values=True, errors="strict")
    cursor = query.get("cursor", [])
    paper = query.get("paper_id", [])
    check(not cursor or len(cursor) == 1 and bool(cursor[0]), 422, "invalid_cursor")
    check(not paper or len(paper) == 1 and 0 < len(paper[0].strip()) <= 256
          and paper[0] == paper[0].strip(), 422, "invalid_paper_id")
    return (cursor[0] if cursor else None, paper[0] if paper else None)


def request_hash(*parts):
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def replay(db, learner_id, key, fingerprint):
    row = db.execute(
        "SELECT request_hash,intake_id FROM school_intake_keys WHERE learner_id=? AND idem_key=?",
        (learner_id, key),
    ).fetchone()
    if row is None:
        return None
    check(row["request_hash"] == fingerprint, 409, "idempotency_conflict")
    return {"intake": entry(db, learner_id, row["intake_id"]), "replayed": True}


def remember(db, learner_id, key, fingerprint, intake_id):
    db.execute("INSERT INTO school_intake_keys VALUES (?,?,?,?)",
               (learner_id, key, fingerprint, intake_id))
    return {"intake": entry(db, learner_id, intake_id), "replayed": False}


def upload(db, learner_id, actor, key, mime, filename, data):
    sha = hashlib.sha256(data).hexdigest()
    fingerprint = request_hash("upload", mime, filename, sha)
    prior = replay(db, learner_id, key, fingerprint)
    if prior is not None:
        return prior
    validate_file(mime, data)
    intake_id, now = "intake_" + secrets.token_hex(16), int(time.time())
    db.execute(
        """INSERT INTO school_intakes
           (id,learner_id,uploader_id,status,revision,attempt,filename,mime,size,sha256,attachment,created_at,updated_at)
           VALUES (?,?,?,'received',1,1,?,?,?,?,?,?,?)""",
        (intake_id, learner_id, actor, filename, mime, len(data), sha, data, now, now),
    )
    db.execute("INSERT INTO school_intake_events VALUES (?,1,?,NULL,'received',?,NULL,NULL)",
               (intake_id, actor, now))
    return remember(db, learner_id, key, fingerprint, intake_id)


def transition(db, current, actor, target, *, retry=False, reason_code=None, paper_id=None):
    now = int(time.time())
    revision = current["revision"] + 1
    updated = db.execute(
        """UPDATE school_intakes SET status=?,revision=?,attempt=attempt+?,updated_at=?,reason_code=?,paper_id=?
           WHERE learner_id=? AND id=? AND revision=?""",
        (target, revision, int(retry), now, reason_code, paper_id,
         current["learner_id"], current["id"], current["revision"]),
    )
    check(updated.rowcount == 1, 409, "stale_revision")
    db.execute("INSERT INTO school_intake_events VALUES (?,?,?,?,?,?,?,?)",
               (current["id"], revision, actor, current["status"], target, now, reason_code, paper_id))


def change_by_owner(db, learner_id, intake_id, actor, action, key, revision):
    current = entry(db, learner_id, intake_id)
    fingerprint = request_hash(action, intake_id, revision)
    prior = replay(db, learner_id, key, fingerprint)
    if prior is not None:
        return prior
    check(current["revision"] == revision, 409, "stale_revision")
    retry = action == "retry"
    allowed = {"failed"} if retry else CANCELLABLE
    check(current["status"] in allowed, 409, "invalid_status_transition")
    transition(db, current, actor, "received" if retry else "cancelled", retry=retry)
    return remember(db, learner_id, key, fingerprint, intake_id)


def review(db, *, learner_id, intake_id, operator_id, authorize_operator,
           expected_revision, status, reason_code=None, paper_id=None):
    """Internal integration hook. The caller must authenticate and authorize the operator."""
    if not db.in_transaction:
        raise RuntimeError("manual intake review requires a caller-owned write transaction")
    check(callable(authorize_operator) and authorize_operator(db, operator_id, learner_id),
          404, "not_found")
    current = entry(db, learner_id, intake_id)
    check(type(expected_revision) is int and expected_revision == current["revision"],
          409, "stale_revision")
    allowed = {"received": {"processing"}, "processing": {"needs_info", "filed", "failed"}}
    check(isinstance(status, str) and status in allowed.get(current["status"], set()),
          409, "invalid_status_transition")
    if status in {"needs_info", "failed"}:
        check(isinstance(reason_code, str) and reason_code in REASONS, 422, "invalid_reason")
    else:
        check(reason_code is None, 422, "invalid_reason")
    if status == "filed":
        check(isinstance(paper_id, str) and bool(paper_id), 422, "paper_required")
        check(paper_exists(db, learner_id, paper_id), 422, "paper_not_in_learner_archive")
    else:
        check(paper_id is None, 422, "unexpected_paper")
    transition(db, current, operator_id, status, reason_code=reason_code, paper_id=paper_id)
    return entry(db, learner_id, intake_id)


def attachment(handler, learner_id, intake_id):
    row = handler.db.execute(
        "SELECT attachment,sha256,filename,mime,size FROM school_intakes WHERE learner_id=? AND id=?",
        (learner_id, intake_id),
    ).fetchone()
    check(row is not None, 404, "not_found")
    data = row["attachment"]
    check(len(data) == row["size"] and hashlib.sha256(data).hexdigest() == row["sha256"],
          409, "attachment_integrity_mismatch")
    name = quote(row["filename"], safe="")
    extension = MIME_EXTENSIONS[row["mime"]][0]
    return handler.reply(data, mime=row["mime"], headers={
        "Content-Disposition": f"attachment; filename=\"school-exam{extension}\"; filename*=UTF-8''{name}",
        "Accept-Ranges": "none",
    })


def route(handler, path, require):
    """Call from candidate Handler.route after dispatch's boundary and transaction checks."""
    match = ROUTE.fullmatch(path)
    if not match:
        return None
    try:
        return _route(handler, *match.groups())
    except IntakeError as exc:
        require(False, exc.status, exc.code)


def _route(handler, learner_id, intake_id, action):
    db = handler.db
    method = handler.command
    read = method in {"GET", "HEAD"}
    user = handler.authenticate(write=not read)
    owner = db.execute("SELECT owner FROM learners WHERE id=?", (learner_id,)).fetchone()
    check(owner is not None and owner["owner"] == user["id"], 404, "not_found")
    if read and action == "attachment":
        return attachment(handler, learner_id, intake_id)
    if read and action is None and intake_id is not None:
        return handler.reply({"intake": entry(db, learner_id, intake_id)})
    if read and intake_id is None:
        try:
            cursor, paper_id = list_query(handler.path)
        except UnicodeError:
            raise IntakeError(422, "invalid_list_query") from None
        return handler.reply(list_entries(db, learner_id, cursor, paper_id=paper_id,
                                          cursor_key=handler.app.key))
    check(method == "POST" and (intake_id is None or action in {"cancel", "retry"}),
          405, "method_not_allowed")
    if not db.in_transaction:
        raise RuntimeError("school intake writes require the runtime transaction")
    keys = handler.headers.get_all("Idempotency-Key", [])
    check(len(keys) == 1 and KEY.fullmatch(keys[0]), 422, "idempotency_key_required")
    key = keys[0]
    lengths = handler.headers.get_all("Content-Length", [])
    check(len(lengths) == 1 and re.fullmatch(r"[0-9]{1,19}", lengths[0]),
          400, "invalid_content_length")
    if intake_id is None:
        check(int(lengths[0]) <= MAX_UPLOAD, 413, "school_intake_too_large")
        types = handler.headers.get_all("Content-Type", [])
        check(len(types) == 1 and types[0].strip().lower() in MIME_EXTENSIONS,
              415, "unsupported_file_type")
        mime = types[0].strip().lower()
        names = handler.headers.get_all("X-Filename", [])
        check(len(names) == 1, 422, "invalid_filename")
        name = safe_filename(names[0], mime)
        result = upload(db, learner_id, user["id"], key, mime, name, handler.input(raw=True))
        return handler.reply(result, 200 if result["replayed"] else 201)
    body = handler.input()
    revision = body.get("expected_revision")
    check(set(body) == {"expected_revision"} and type(revision) is int and revision >= 1,
          422, "invalid_expected_revision")
    return handler.reply(change_by_owner(db, learner_id, intake_id, user["id"], action, key, revision))
