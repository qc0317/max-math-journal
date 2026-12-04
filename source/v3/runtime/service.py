"""Loopback-only phase05 service. Synthetic test data; no production deployment."""
import argparse
import contextlib
import datetime as dt
import hashlib
import hmac
import importlib.util
import json
import mimetypes
import os
import re
import secrets
import shutil
import socket
import sqlite3
import threading
import time
import uuid
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, unquote, quote

ROOT = Path(__file__).resolve().parents[2]
_proxy_spec = importlib.util.spec_from_file_location(
    "shiji_runtime_http_boundary", Path(__file__).resolve().with_name("http_boundary.py")
)
http_boundary = importlib.util.module_from_spec(_proxy_spec)
_proxy_spec.loader.exec_module(http_boundary)
REVIEW = ROOT/'reviews/shared-personal-phase45-20261121'
MAX_BODY = 4 * 1024 * 1024
SCOPES = {'records:read', 'records:write', 'assets:read', 'assets:write'}
KINDS = {'SourceAudit', 'LearningSession', 'Attempt', 'Assessment', 'Analysis', 'StructuralChild', 'FilePracticeCandidate', 'PrivateAssetRef'}
COOKIE = 'shiji_v3_sid'
CATALOG = {'id':'Q-DEMO', 'version_id':'Q-DEMO@1', 'version':1, 'statement':'计算2+3。', 'reference_answer':'5', 'solution':'2+3=5。', 'visibility':'controlled', 'synthetic':True}


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def digest(data):
    return hashlib.sha256(data if isinstance(data, bytes) else data.encode()).hexdigest()


def strict_pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('duplicate JSON key')
        result[key] = value
    return result


def invalid_constant(_):
    raise ValueError('non-finite JSON number')


def new_id(prefix):
    return prefix+'_'+uuid.uuid4().hex


class APIError(Exception):
    def __init__(self, status, code):
        self.status, self.code = status, code


def require(condition, status=422, code='invalid_request'):
    if not condition:
        raise APIError(status, code)


def text(value, maximum=256, minimum=1):
    require(isinstance(value, str) and minimum <= len(value) <= maximum)
    return value


def safe_root(path):
    p = Path(path).resolve()
    allowed = [ROOT/'build/v3-phase45/runtime', REVIEW/'lei2/targets', REVIEW/'producer/runtime-tests']
    if not any(p.is_relative_to(a.resolve()) and p != a.resolve().parent for a in allowed):
        raise ValueError('State/backup target outside approved isolated roots')
    return p


def timestamp(value, default=None):
    if value is None:
        return default
    require(isinstance(value, str), code='invalid_time')
    try:
        parsed = dt.datetime.fromisoformat(value.replace('Z','+00:00'))
        require(parsed.tzinfo is not None, code='timezone_required')
        return int(parsed.timestamp())
    except (ValueError, OverflowError):
        raise APIError(422, 'invalid_time')


@contextlib.contextmanager
def transaction(db):
    db.execute('BEGIN IMMEDIATE')
    try:
        yield
        db.execute('COMMIT')
    except BaseException:
        db.execute('ROLLBACK')
        raise


class App:
    def __init__(self, state_root, seed=False):
        self.implementation_sha256 = digest(Path(__file__).read_bytes())
        self.root = safe_root(state_root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.files = self.root/'private-files'
        self.files.mkdir(exist_ok=True)
        self.db_path = self.root/'state.sqlite3'
        key_path = self.root/'server-key.bin'
        if not key_path.exists():
            key_path.write_bytes(secrets.token_bytes(32))
        self.key = key_path.read_bytes()
        self.login_lock = threading.Lock()
        self.login_failures = {}
        with contextlib.closing(self.connect()) as db:
            db.execute('PRAGMA journal_mode=WAL')
            db.executescript('''
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,salt BLOB NOT NULL,password_hash TEXT NOT NULL,epoch INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL DEFAULT 'active',role TEXT NOT NULL DEFAULT 'member');
CREATE TABLE IF NOT EXISTS learners(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES users(id),display_name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),epoch INTEGER NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS grants(id TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES users(id),learner_id TEXT NOT NULL REFERENCES learners(id),scopes TEXT NOT NULL,starts INTEGER NOT NULL,expires INTEGER,revoked INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value INTEGER NOT NULL);
INSERT OR IGNORE INTO meta VALUES('authorization_version',1);
CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,learner_id TEXT NOT NULL REFERENCES learners(id),actor TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL,payload TEXT NOT NULL,payload_hash TEXT NOT NULL,created INTEGER NOT NULL,parent_id TEXT REFERENCES records(id),source_identity TEXT,UNIQUE(learner_id,source_identity));
CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,learner_id TEXT NOT NULL REFERENCES learners(id),actor TEXT NOT NULL REFERENCES users(id),storage_key TEXT UNIQUE NOT NULL,filename TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,sha256 TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS imports(id TEXT PRIMARY KEY,actor TEXT NOT NULL REFERENCES users(id),learner_id TEXT NOT NULL REFERENCES learners(id),envelope TEXT NOT NULL,envelope_hash TEXT NOT NULL,status TEXT NOT NULL,result TEXT);
CREATE TABLE IF NOT EXISTS import_keys(actor TEXT NOT NULL,learner_id TEXT NOT NULL,idem_key TEXT NOT NULL,envelope_hash TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(actor,learner_id,idem_key));
CREATE TABLE IF NOT EXISTS mutation_keys(actor TEXT NOT NULL,learner_id TEXT NOT NULL,operation TEXT NOT NULL,idem_key TEXT NOT NULL,request_hash TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(actor,learner_id,operation,idem_key));
''')
            if seed and not db.execute('SELECT 1 FROM users LIMIT 1').fetchone():
                fixtures = {'synthetic_only':True, 'accounts':{}}
                with transaction(db):
                    for key in ['a','b','parent','admin']:
                        email = key+'@example.test'
                        password = secrets.token_urlsafe(18)
                        uid = self.create_user(db, email, password)
                        learner = None
                        if key in ['a','b']:
                            learner = 'learner-'+key
                            db.execute('INSERT INTO learners VALUES(?,?,?)',(learner,uid,'Synthetic '+key.upper()))
                        if key == 'admin':
                            db.execute("UPDATE users SET role='admin' WHERE id=?",(uid,))
                        fixtures['accounts'][key] = {'id':uid,'email':email,'password':password,'learner_id':learner}
                (self.root/'qa-fixtures.json').write_text(json.dumps(fixtures,indent=2)+'\n',encoding='utf8')

    def connect(self):
        db = sqlite3.connect(self.db_path, timeout=20, isolation_level=None)
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('PRAGMA busy_timeout=20000')
        return db

    @staticmethod
    def password_hash(password, salt):
        return hashlib.pbkdf2_hmac('sha256',password.encode(),salt,600000).hex()

    def create_user(self, db, email, password):
        text(email, 160); text(password, 1024, 12)
        require(re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email) is not None)
        uid, salt = new_id('account'), secrets.token_bytes(16)
        db.execute('INSERT INTO users(id,email,salt,password_hash) VALUES(?,?,?,?)',(uid,email.lower(),salt,self.password_hash(password,salt)))
        return uid

    @staticmethod
    def version(db):
        return db.execute("SELECT value FROM meta WHERE key='authorization_version'").fetchone()[0]

    @staticmethod
    def bump(db):
        db.execute("UPDATE meta SET value=value+1 WHERE key='authorization_version'")

    def csrf(self, raw_token):
        return hmac.new(self.key, ('csrf:'+raw_token).encode(), hashlib.sha256).hexdigest()

    def grant_scopes(self, db, user_id, learner_id):
        owner = db.execute('SELECT owner FROM learners WHERE id=?',(learner_id,)).fetchone()
        if not owner:
            return set()
        if owner['owner'] == user_id:
            return set(SCOPES)
        now = int(time.time())
        result = set()
        for row in db.execute('SELECT * FROM grants WHERE account_id=? AND learner_id=? AND revoked=0 AND starts<=? AND (expires IS NULL OR expires>?)',(user_id,learner_id,now,now)):
            scopes = json.loads(row['scopes'])
            if isinstance(scopes,list) and set(scopes) <= SCOPES:
                result.update(scopes)
        return result

    def permitted(self, db, user, learner, scope):
        require(scope in self.grant_scopes(db,user['id'],learner),404,'not_found')

    def context(self, db, user, raw_token):
        learners = []
        for row in db.execute('SELECT id,display_name FROM learners ORDER BY id'):
            scopes = self.grant_scopes(db,user['id'],row['id'])
            if scopes:
                learners.append({**dict(row),'scopes':sorted(scopes)})
        return {'account':{'id':user['id'],'email':user['email'],'role':user['role']},'csrf_token':self.csrf(raw_token),'auth_epoch':user['epoch'],'authorization_version':self.version(db),'learners':learners}

    @staticmethod
    def record(row):
        return {'id':row['id'],'learner_id':row['learner_id'],'actor_account_id':row['actor'],'kind':row['kind'],'payload':json.loads(row['payload']),'created_at':row['created'],'parent_id':row['parent_id']}

    def validate_envelope(self, envelope):
        require(isinstance(envelope,dict) and envelope.get('schema')=='shiji-private-import-v1',422,'invalid_import_schema')
        for key in ['source_namespace','source_instance_id','source_fingerprint']:
            text(envelope.get(key),256)
        require(envelope.get('binding_status')=='unbound_import_candidate',422,'import_requires_unbound_payload')
        entities = envelope.get('entities')
        require(isinstance(entities,list) and 0 < len(entities) <= 5000,422,'invalid_import_entities')
        seen = set()
        by_kind = {}
        for entity in entities:
            require(isinstance(entity,dict) and entity.get('kind') in KINDS)
            text(entity.get('old_id'),512)
            require(isinstance(entity.get('payload'),dict) and 'source_ref' in entity)
            pair = (entity['kind'],entity['old_id'])
            require(pair not in seen,422,'duplicate_import_identity')
            seen.add(pair); by_kind.setdefault(entity['kind'],set()).add(entity['old_id'])
            payload = entity['payload']
            require(payload.get('learner_id') is None and payload.get('actor_account_id') is None,422,'import_owner_must_remain_unbound')
        for entity in entities:
            payload, kind = entity['payload'], entity['kind']
            if kind == 'Attempt':
                require(payload.get('session_id') in by_kind.get('LearningSession',set()),422,'import_parent_missing')
                require(payload.get('question_version_id') is None or payload['question_version_id']=='Q-DEMO@1',422,'unknown_question_version')
            if kind in ['Assessment','StructuralChild']:
                require(payload.get('attempt_id') in by_kind.get('Attempt',set()),422,'import_parent_missing')
        return entities

    def insert_record(self, db, user, learner, kind, payload, parent=None, key=None):
        self.permitted(db,user,learner,'records:write')
        request_hash = digest(canonical({'kind':kind,'payload':payload,'parent':parent}))
        if key is not None:
            text(key,160)
            prior = db.execute('SELECT * FROM mutation_keys WHERE actor=? AND learner_id=? AND operation=? AND idem_key=?',(user['id'],learner,kind,key)).fetchone()
            if prior:
                require(prior['request_hash']==request_hash,409,'idempotency_conflict')
                return {**json.loads(prior['result']),'replay':True}
        rid = new_id('record')
        db.execute('INSERT INTO records VALUES(?,?,?,?,?,?,?,?,?)',(rid,learner,user['id'],kind,canonical(payload),digest(canonical(payload)),int(time.time()),parent,None))
        result = {'record':self.record(db.execute('SELECT * FROM records WHERE id=?',(rid,)).fetchone()),'replay':False}
        if key is not None:
            db.execute('INSERT INTO mutation_keys VALUES(?,?,?,?,?,?)',(user['id'],learner,kind,key,request_hash,canonical(result)))
        return result


class Handler(BaseHTTPRequestHandler):
    server_version = 'ShijiLocalPhase05'
    protocol_version = 'HTTP/1.1'

    @property
    def app(self):
        return self.server.app

    def log_message(self, *_):
        pass

    def common_headers(self):
        self.send_header('Cache-Control','no-store, private')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; frame-src blob:; object-src 'none'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
        if getattr(self,'user',None):
            self.send_header('X-Auth-Epoch',str(self.user['epoch']))
            self.send_header('X-Authorization-Version',str(self.response_version if self.response_version is not None else self.app.version(self.db)))

    def send_bytes(self, data, mime, status=200, extra=None):
        self.send_response(status)
        self.common_headers()
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        for key,value in (extra or {}).items():
            self.send_header(key,value)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(data)

    def send_json(self, value, status=200, extra=None):
        if getattr(self,'user',None) and isinstance(value,dict):
            value = {**value,'auth_epoch':self.user['epoch'],'authorization_version':self.response_version if self.response_version is not None else self.app.version(self.db)}
        self.send_bytes(json.dumps(value,ensure_ascii=False).encode(),'application/json; charset=utf-8',status,extra)

    def input(self, raw=False):
        length = self.headers.get('Content-Length','0')
        require(length.isdigit(),400,'invalid_content_length')
        count = int(length)
        require(0 <= count <= MAX_BODY,413,'body_too_large')
        require(not self.headers.get('Transfer-Encoding'),400,'unsupported_transfer_encoding')
        data = self.rfile.read(count)
        require(len(data)==count,400,'incomplete_body')
        if raw:
            return data
        require(self.headers.get('Content-Type','').split(';')[0].strip().lower()=='application/json',415,'json_required')
        try:
            result = json.loads(data or b'{}',object_pairs_hook=strict_pairs,parse_constant=invalid_constant)
        except (ValueError,UnicodeError):
            raise APIError(400,'invalid_json')
        require(isinstance(result,dict))
        return result

    def authenticate(self, write=False):
        try:
            cookie = SimpleCookie(); cookie.load(self.headers.get('Cookie',''))
            token = cookie[COOKIE].value if COOKIE in cookie else ''
        except Exception:
            token = ''
        require(bool(re.fullmatch(r'[A-Za-z0-9_-]{40,100}',token)),401,'unauthorized')
        row = self.db.execute('SELECT u.*,s.epoch AS session_epoch,s.expires FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?',(digest(token),)).fetchone()
        require(row is not None and row['status']=='active' and row['expires']>int(time.time()) and row['epoch']==row['session_epoch'],401,'unauthorized')
        self.user, self.raw_token = row, token
        if write:
            require(hmac.compare_digest(self.headers.get('X-CSRF-Token',''),self.app.csrf(token)),403,'csrf_failed')
        return row

    def boundary(self):
        proxy = getattr(self.server, 'http_boundary', None)
        if proxy is not None:
            try:
                proxy.verify(self.client_address[0], self.headers, self.command)
            except http_boundary.BoundaryError as exc:
                raise APIError(exc.status, exc.code) from None
            require(len(self.path)<=4096,414,'uri_too_long')
            return
        expected = '127.0.0.1:'+str(self.server.server_port)
        require(self.headers.get('Host') == expected,403,'invalid_host')
        origin = self.headers.get('Origin')
        require(origin is None or origin == 'http://'+expected,403,'invalid_origin')
        require(self.headers.get('Sec-Fetch-Site') not in ['cross-site'],403,'cross_site_request')
        require(len(self.path)<=4096,414,'uri_too_long')

    def session_cookie(self, value, max_age):
        fields = f'{COOKIE}={value}; HttpOnly; SameSite=Strict; Path=/; Max-Age={max_age}'
        if getattr(self.server, 'http_boundary', None) is not None:
            fields += '; Secure'
        return fields

    def do_OPTIONS(self): self.dispatch()
    def do_GET(self): self.dispatch()
    def do_HEAD(self): self.dispatch()
    def do_POST(self): self.dispatch()
    def do_DELETE(self): self.dispatch()
    def do_PUT(self): self.dispatch()

    def dispatch(self):
        self.user = None
        self.response_version = None
        self.rollback_files = []
        with contextlib.closing(self.app.connect()) as self.db:
            try:
                self.boundary()
                parsed = urlsplit(self.path)
                path = unquote(parsed.path)
                require('\\' not in path and '..' not in path and '%' not in path,404,'not_found')
                self.path_only, self.query = path, parse_qs(parsed.query)
                require(self.command != 'OPTIONS',403,'cors_not_allowed')
                if self.command in ['POST','DELETE','PUT']:
                    with transaction(self.db):
                        result = self.route(path)
                        self.response_version = self.app.version(self.db)
                    self.rollback_files.clear()
                else:
                    self.db.execute('BEGIN')
                    try:
                        result = self.route(path)
                        self.response_version = self.app.version(self.db)
                    finally:
                        self.db.execute('ROLLBACK')
                value, status, headers, mime = result
                if mime is None:
                    self.send_json(value,status,headers)
                else:
                    self.send_bytes(value,mime,status,headers)
            except APIError as exc:
                self.close_connection = True
                self.send_json({'error':exc.code},exc.status,{'Connection':'close'})
            except sqlite3.IntegrityError:
                self.close_connection = True
                self.send_json({'error':'conflict'},409,{'Connection':'close'})
            except (BrokenPipeError,ConnectionResetError):
                self.close_connection = True
            except Exception:
                self.close_connection = True
                self.send_json({'error':'internal_error'},500,{'Connection':'close'})
            finally:
                for p in self.rollback_files:
                    if p.resolve().is_relative_to(self.app.files.resolve()):
                        p.unlink(missing_ok=True)

    @staticmethod
    def reply(value, status=200, headers=None, mime=None):
        return value,status,headers or {},mime

    def route(self, path):
        method = self.command
        read = method in ['GET','HEAD']
        if read and path == '/health':
            return self.reply({'ok':True,'bind':'127.0.0.1','schema':'phase05-http-v1','synthetic_only':True,'implementation_sha256':self.app.implementation_sha256})
        if read and path in ['/','/client.js','/harness.css']:
            name = 'index.html' if path=='/' else path[1:]
            p = ROOT/'v3/runtime'/name
            require(p.is_file(),503,'harness_pending')
            mime = 'text/html; charset=utf-8' if name.endswith('.html') else 'application/javascript; charset=utf-8' if name.endswith('.js') else 'text/css; charset=utf-8'
            return self.reply(p.read_bytes(),mime=mime)
        if method == 'POST' and path == '/api/v1/session/login':
            body = self.input()
            email = text(body.get('email'),160).lower()
            password = text(body.get('password'),1024,0)
            now = time.time()
            with self.app.login_lock:
                failures = [x for x in self.app.login_failures.get(email,[]) if now-x<60]
                require(len(failures)<10,429,'login_rate_limited')
            user = self.db.execute('SELECT * FROM users WHERE email=?',(email,)).fetchone()
            salt = user['salt'] if user else b'\x00'*16
            actual = self.app.password_hash(password,salt)
            valid = user is not None and user['status']=='active' and hmac.compare_digest(actual,user['password_hash'])
            if not valid:
                with self.app.login_lock:
                    self.app.login_failures[email] = failures+[now]
                raise APIError(401,'invalid_credentials')
            with self.app.login_lock:
                self.app.login_failures.pop(email,None)
            # Rotating accounts in this browser invalidates its preceding SID;
            # other independently authenticated devices remain separate.
            try:
                old_cookie=SimpleCookie();old_cookie.load(self.headers.get('Cookie',''))
                if COOKIE in old_cookie:
                    self.db.execute('DELETE FROM sessions WHERE token_hash=?',(digest(old_cookie[COOKIE].value),))
            except Exception:
                pass
            token = secrets.token_urlsafe(32)
            self.db.execute('INSERT INTO sessions VALUES(?,?,?,?)',(digest(token),user['id'],user['epoch'],int(now)+3600))
            self.user, self.raw_token = user,token
            return self.reply(self.app.context(self.db,user,token),headers={'Set-Cookie':self.session_cookie(token,3600)})
        if method == 'POST' and path == '/api/v1/accounts':
            body = self.input()
            require(set(body)<={'email','password','display_name'},422,'unknown_account_fields')
            uid = self.app.create_user(self.db,body.get('email'),body.get('password'))
            learner = new_id('learner')
            display_name = text(body.get('display_name','New learner'),80)
            self.db.execute('INSERT INTO learners VALUES(?,?,?)',(learner,uid,display_name))
            self.app.bump(self.db)
            return self.reply({'account_id':uid,'learner_id':learner,'records':0},201)
        if not path.startswith('/api/v1/'):
            raise APIError(404,'not_found')
        user = self.authenticate(write=not read)
        if read and path == '/api/v1/session':
            return self.reply(self.app.context(self.db,user,self.raw_token))
        if method == 'POST' and path == '/api/v1/session/logout':
            self.input()
            self.db.execute('DELETE FROM sessions WHERE user_id=?',(user['id'],))
            self.db.execute('UPDATE users SET epoch=epoch+1 WHERE id=?',(user['id'],))
            self.app.bump(self.db)
            self.user = self.db.execute('SELECT * FROM users WHERE id=?',(user['id'],)).fetchone()
            return self.reply({'ok':True},headers={'Set-Cookie':self.session_cookie('',0)})
        if read and path == '/api/v1/me/learners':
            return self.reply({'learners':self.app.context(self.db,user,self.raw_token)['learners']})
        if read and path == '/api/v1/content/questions/Q-DEMO':
            require(self.query.get('version',['1'])==['1'],404,'not_found')
            return self.reply({'question':CATALOG})
        match = re.fullmatch(r'/api/v1/learners/([A-Za-z0-9_-]+)/(?P<action>attempts|records|assets|grants|progress|imports/preview)',path)
        if match:
            learner, action = match.group(1),match.group('action')
            if action in ['attempts','records','progress'] and read:
                self.app.permitted(self.db,user,learner,'records:read')
                args = [learner]
                sql = 'SELECT * FROM records WHERE learner_id=?'
                kind = 'Attempt' if action=='attempts' else self.query.get('kind',[None])[0]
                if kind:
                    sql += ' AND kind=?';args.append(text(kind,80))
                rows = list(self.db.execute(sql+' ORDER BY created,id',args))
                query = self.query.get('q',[''])[0]
                require(len(query)<=120)
                if query:
                    rows = [x for x in rows if query.casefold() in x['payload'].casefold()]
                if action == 'progress':
                    counts = {}
                    for row in rows:
                        counts[row['kind']] = counts.get(row['kind'],0)+1
                    return self.reply({'counts':counts,'derived':True})
                try:
                    limit = int(self.query.get('limit',['1000'])[0])
                except ValueError:
                    raise APIError(422,'invalid_limit')
                require(1<=limit<=1000)
                return self.reply({'records':[self.app.record(x) for x in rows[:limit]],'total':len(rows)})
            if action=='attempts' and method=='POST':
                self.app.permitted(self.db,user,learner,'records:write')
                body = self.input()
                require(set(body)<={'question_version_id','answer','response_format','working_evidence_present','idempotency_key'},422,'unknown_attempt_fields')
                require(body.get('question_version_id')=='Q-DEMO@1',422,'unknown_question_version')
                require('answer' in body)
                fmt = body.get('response_format','unknown')
                require(fmt in ['choice','numeric','expression','text','image','mixed','none','unknown'])
                evidence = body.get('working_evidence_present')
                require(evidence is None or type(evidence) is bool)
                payload = {'question_version_id':'Q-DEMO@1','answer':body['answer'],'response_format':fmt,'working_evidence_present':evidence,'result':'pending','verification_scope':'unreviewed','method':'unknown'}
                return self.reply(self.app.insert_record(self.db,user,learner,'Attempt',payload,key=self.headers.get('Idempotency-Key') or body.get('idempotency_key')),201)
            if action=='assets':
                if read:
                    self.app.permitted(self.db,user,learner,'assets:read')
                    rows=self.db.execute('SELECT id,filename,mime,size,sha256 FROM assets WHERE learner_id=? ORDER BY id',(learner,)).fetchall()
                    return self.reply({'assets':[dict(x) for x in rows]})
                if method=='POST':
                    self.app.permitted(self.db,user,learner,'assets:write')
                    data = self.input(raw=True)
                    require(bool(data),422,'empty_asset')
                    filename = text(unquote(self.headers.get('X-Filename','attachment.bin')),120)
                    require(not any(c in filename for c in '\r\n/\\\x00'),422,'invalid_filename')
                    mime = self.headers.get('X-Content-Type','application/octet-stream').split(';')[0].lower()
                    allowed={'application/octet-stream','text/plain','application/pdf','image/png','image/jpeg','image/webp'}
                    require(mime in allowed,415,'unsupported_asset_type')
                    if mime=='image/png':require(data.startswith(b'\x89PNG\r\n\x1a\n'),422,'invalid_asset_content')
                    if mime=='image/jpeg':require(data.startswith(b'\xff\xd8'),422,'invalid_asset_content')
                    if mime=='image/webp':require(data.startswith(b'RIFF') and data[8:12]==b'WEBP',422,'invalid_asset_content')
                    if mime=='application/pdf':require(data.startswith(b'%PDF-'),422,'invalid_asset_content')
                    aid,key=new_id('asset'),secrets.token_hex(24)
                    p=self.app.files/key
                    with p.open('xb') as handle:handle.write(data)
                    self.rollback_files.append(p)
                    self.db.execute('INSERT INTO assets VALUES(?,?,?,?,?,?,?,?,?)',(aid,learner,user['id'],key,filename,mime,len(data),digest(data),int(time.time())))
                    return self.reply({'asset':{'id':aid,'filename':filename,'mime':mime,'size':len(data),'sha256':digest(data)}},201)
            if action=='grants' and method=='POST':
                owner=self.db.execute('SELECT owner FROM learners WHERE id=?',(learner,)).fetchone()
                require(owner is not None and owner['owner']==user['id'],404,'not_found')
                body=self.input();require(set(body)<={'account_id','scopes','starts_at','expires_at'})
                account_id=text(body.get('account_id'),100)
                require(self.db.execute('SELECT 1 FROM users WHERE id=? AND status=?',(account_id,'active')).fetchone() is not None,404,'not_found')
                scopes=body.get('scopes');require(isinstance(scopes,list) and bool(scopes) and all(isinstance(x,str) for x in scopes) and set(scopes)<=SCOPES,422,'invalid_scope')
                starts=timestamp(body.get('starts_at'),int(time.time()));expires=timestamp(body.get('expires_at'))
                require(expires is None or expires>starts,422,'invalid_grant_window')
                gid=new_id('grant')
                self.db.execute('INSERT INTO grants VALUES(?,?,?,?,?,?,0,1)',(gid,account_id,learner,canonical(sorted(set(scopes))),starts,expires))
                self.app.bump(self.db)
                return self.reply({'grant':{'id':gid,'account_id':account_id,'learner_id':learner,'scopes':scopes,'starts_at':starts,'expires_at':expires,'version':1}},201)
            if action=='imports/preview' and method=='POST':
                self.app.permitted(self.db,user,learner,'records:write')
                body=self.input();require(set(body)=={'envelope'})
                envelope=body['envelope'];entities=self.app.validate_envelope(envelope)
                bid=new_id('import')
                self.db.execute('INSERT INTO imports VALUES(?,?,?,?,?,?,NULL)',(bid,user['id'],learner,canonical(envelope),digest(canonical(envelope)),'preview'))
                return self.reply({'batch_id':bid,'entities':len(entities),'status':'preview','unknown_historical_versions':sum(x['kind']=='Attempt' and x['payload'].get('question_version_id') is None for x in entities)},201)
            raise APIError(405,'method_not_allowed')

        match=re.fullmatch(r'/api/v1/attempts/([A-Za-z0-9_-]+)(?:/(corrections|assessments))?',path)
        if match:
            rid,action=match.groups()
            row=self.db.execute('SELECT * FROM records WHERE id=? AND kind=?',(rid,'Attempt')).fetchone()
            require(row is not None,404,'not_found')
            self.app.permitted(self.db,user,row['learner_id'],'records:read' if read else 'records:write')
            if read and not action:return self.reply({'record':self.app.record(row)})
            require(method=='POST' and action is not None,405,'method_not_allowed')
            body=self.input()
            if action=='corrections':
                require(set(body)<={'answer','idempotency_key'} and 'answer' in body)
                payload={'answer':body['answer'],'original_attempt_id':rid,'is_independent_retest':False}
                kind='Correction'
            else:
                require(set(body)<={'result','verification_scope','method','idempotency_key'})
                require(body.get('result') in ['correct','partial','wrong','blank','pending','unknown'])
                require(body.get('method','self')=='self',422,'unsupported_reviewer_method')
                require(body.get('verification_scope','answer_only') in ['answer_only','unreviewed'],422,'process_not_reviewed')
                payload={'result':body['result'],'method':'self','verification_scope':body.get('verification_scope','answer_only'),'reviewer_account_id':user['id']}
                kind='Assessment'
            return self.reply(self.app.insert_record(self.db,user,row['learner_id'],kind,payload,rid,self.headers.get('Idempotency-Key') or body.get('idempotency_key')),201)

        match=re.fullmatch(r'/api/v1/access-grants/([A-Za-z0-9_-]+)',path)
        if match and method=='DELETE':
            row=self.db.execute('SELECT g.*,l.owner FROM grants g JOIN learners l ON l.id=g.learner_id WHERE g.id=?',(match.group(1),)).fetchone()
            require(row is not None and row['owner']==user['id'],404,'not_found')
            if not row['revoked']:
                self.db.execute('UPDATE grants SET revoked=1,version=version+1 WHERE id=?',(row['id'],));self.app.bump(self.db)
            return self.reply({'ok':True})

        match=re.fullmatch(r'/api/v1/assets/([A-Za-z0-9_-]+)(?:/(preview|print))?',path)
        if match and read:
            row=self.db.execute('SELECT * FROM assets WHERE id=?',(match.group(1),)).fetchone()
            require(row is not None,404,'not_found')
            self.app.permitted(self.db,user,row['learner_id'],'assets:read')
            key=row['storage_key'];require(re.fullmatch(r'[a-f0-9]{48}',key) is not None,503,'asset_unavailable')
            p=(self.app.files/key).resolve();require(p.is_relative_to(self.app.files.resolve()) and p.is_file(),503,'asset_unavailable')
            data=p.read_bytes();require(len(data)==row['size'] and digest(data)==row['sha256'],503,'asset_unavailable')
            full=len(data);status=200
            headers={'Accept-Ranges':'bytes','Content-Disposition':"attachment; filename*=UTF-8''"+quote(row['filename'],safe='')}
            raw_range=self.headers.get('Range')
            if raw_range:
                part=re.fullmatch(r'bytes=(\d*)-(\d*)',raw_range)
                require(part is not None and any(part.groups()),416,'invalid_range')
                a,b=part.groups()
                if not a:
                    n=int(b);require(n>0,416,'invalid_range');start=max(0,full-n);end=full-1
                else:
                    start=int(a);end=min(int(b),full-1) if b else full-1
                require(0<=start<=end<full,416,'invalid_range')
                data=data[start:end+1];status=206;headers['Content-Range']=f'bytes {start}-{end}/{full}'
            return self.reply(data,status,headers,row['mime'])

        match=re.fullmatch(r'/api/v1/imports/([A-Za-z0-9_-]+)(?:/(commit))?',path)
        if match:
            bid,action=match.groups();batch=self.db.execute('SELECT * FROM imports WHERE id=? AND actor=?',(bid,user['id'])).fetchone()
            require(batch is not None,404,'not_found')
            self.app.permitted(self.db,user,batch['learner_id'],'records:write' if action else 'records:read')
            if read and not action:return self.reply({'batch_id':bid,'status':batch['status'],'result':json.loads(batch['result']) if batch['result'] else None})
            require(method=='POST' and action=='commit',405,'method_not_allowed')
            body=self.input();require(set(body)=={'idempotency_key'});key=text(body.get('idempotency_key'),160)
            envelope=json.loads(batch['envelope']);entities=self.app.validate_envelope(envelope)
            prior=self.db.execute('SELECT * FROM import_keys WHERE actor=? AND learner_id=? AND idem_key=?',(user['id'],batch['learner_id'],key)).fetchone()
            if prior:
                require(prior['envelope_hash']==batch['envelope_hash'],409,'idempotency_conflict')
                return self.reply({**json.loads(prior['result']),'replay':True})
            inserted=0;skipped=0
            for entity in entities:
                identity=canonical([envelope['source_namespace'],envelope['source_instance_id'],entity['kind'],entity['old_id']])
                payload=entity['payload'];payload_hash=digest(canonical(payload))
                existing=self.db.execute('SELECT * FROM records WHERE learner_id=? AND source_identity=?',(batch['learner_id'],identity)).fetchone()
                if existing:
                    require(existing['payload_hash']==payload_hash,409,'source_identity_conflict');skipped+=1;continue
                self.db.execute('INSERT INTO records VALUES(?,?,?,?,?,?,?,?,?)',(new_id('record'),batch['learner_id'],user['id'],entity['kind'],canonical(payload),payload_hash,int(time.time()),None,identity));inserted+=1
            result={'batch_id':bid,'inserted':inserted,'skipped':skipped,'replay':False}
            self.db.execute('INSERT INTO import_keys VALUES(?,?,?,?,?)',(user['id'],batch['learner_id'],key,batch['envelope_hash'],canonical(result)))
            self.db.execute('UPDATE imports SET status=?,result=? WHERE id=?',('committed',canonical(result),bid))
            return self.reply(result)
        raise APIError(404,'not_found')


def backup_state(source, destination):
    source, destination = safe_root(source), safe_root(destination)
    if not (source/'state.sqlite3').is_file() or destination.exists():
        raise ValueError('Backup source missing or destination already exists')
    destination.parent.mkdir(parents=True, exist_ok=True)
    partial = destination.with_name(destination.name+'.partial-'+secrets.token_hex(6))
    assert partial.resolve().is_relative_to(destination.parent.resolve())
    partial.mkdir()
    with contextlib.closing(sqlite3.connect('file:'+(source/'state.sqlite3').as_posix()+'?mode=ro',uri=True)) as src:
        with contextlib.closing(sqlite3.connect(partial/'state.sqlite3')) as dst:
            src.backup(dst)
    shutil.copyfile(source/'server-key.bin',partial/'server-key.bin')
    (partial/'private-files').mkdir()
    with contextlib.closing(sqlite3.connect(partial/'state.sqlite3')) as db:
        assets = db.execute('SELECT storage_key,sha256 FROM assets').fetchall()
    for key, expected in assets:
        if not re.fullmatch('[a-f0-9]{48}',key):
            raise ValueError('Invalid asset storage identity')
        src=(source/'private-files'/key).resolve()
        if not src.is_relative_to((source/'private-files').resolve()) or not src.is_file() or digest(src.read_bytes())!=expected:
            raise ValueError('Asset unavailable or changed; backup not activated')
        shutil.copyfile(src,partial/'private-files'/key)
    files = {p.relative_to(partial).as_posix():digest(p.read_bytes()) for p in partial.rglob('*') if p.is_file()}
    manifest = {'schema':'phase05-backup-v1','created_at':dt.datetime.now(dt.timezone.utc).isoformat(),'files':files,'asset_count':len(assets),'note':'Controlled synthetic local backup. Restore always creates a new target and invalidates backed-up sessions.'}
    (partial/'BACKUP.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8')
    if destination.exists():
        raise ValueError('Backup target appeared; refuse overwrite')
    partial.rename(destination)
    return {'ok':True,'asset_count':len(assets),'manifest_sha256':digest((destination/'BACKUP.json').read_bytes())}


def restore_state(backup, destination):
    backup,destination=safe_root(backup),safe_root(destination)
    if destination.exists():
        raise ValueError('Restore only to a new isolated target; current/newer facts must not be overwritten')
    manifest=json.loads((backup/'BACKUP.json').read_text(encoding='utf8'))
    if manifest.get('schema')!='phase05-backup-v1':
        raise ValueError('Unsupported backup')
    for name,expected in manifest['files'].items():
        if name not in ['state.sqlite3','server-key.bin'] and not re.fullmatch('private-files/[a-f0-9]{48}',name):
            raise ValueError('Invalid backup path')
        p=(backup/name).resolve()
        if not p.is_relative_to(backup.resolve()) or digest(p.read_bytes())!=expected:
            raise ValueError('Backup integrity mismatch')
    if not {'state.sqlite3','server-key.bin'}<=set(manifest['files']):
        raise ValueError('Backup incomplete')
    destination.parent.mkdir(parents=True,exist_ok=True)
    partial=destination.with_name(destination.name+'.partial-'+secrets.token_hex(6))
    assert partial.resolve().is_relative_to(destination.parent.resolve())
    partial.mkdir();(partial/'private-files').mkdir()
    for name in manifest['files']:
        shutil.copyfile(backup/name,partial/name)
    with contextlib.closing(sqlite3.connect(partial/'state.sqlite3')) as db:
        db.execute('PRAGMA foreign_keys=ON')
        for key,expected in db.execute('SELECT storage_key,sha256 FROM assets'):
            if not re.fullmatch('[a-f0-9]{48}',key) or digest((partial/'private-files'/key).read_bytes())!=expected:
                raise ValueError('Restored attachment mismatch')
        db.execute('DELETE FROM sessions')
        db.execute('UPDATE users SET epoch=epoch+1')
        db.execute("UPDATE meta SET value=value+1 WHERE key='authorization_version'")
        db.commit()
    (partial/'server-key.bin').write_bytes(secrets.token_bytes(32))
    (partial/'RESTORE.json').write_text(json.dumps({'schema':'phase05-restore-v1','source_manifest_sha256':digest((backup/'BACKUP.json').read_bytes()),'old_sessions_invalidated':True,'current_target_untouched':True},indent=2)+'\n',encoding='utf8')
    if destination.exists():
        raise ValueError('Restore target appeared; refuse overwrite')
    partial.rename(destination)
    return {'ok':True,'old_sessions_invalidated':True,'asset_count':manifest['asset_count']}


class LoopbackServer(ThreadingHTTPServer):
    # Windows SO_REUSEADDR can allow two live servers on the same address.
    # A single service must fail to start instead of testing the previous one.
    allow_reuse_address = False

    def server_bind(self):
        if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()


def main():
    import sys
    argv=sys.argv[1:]
    if not argv or argv[0].startswith('--'):
        argv=['serve']+argv
    parser=argparse.ArgumentParser(description=__doc__)
    subs=parser.add_subparsers(dest='command',required=True)
    serve=subs.add_parser('serve')
    serve.add_argument('--state-root',type=Path,required=True)
    serve.add_argument('--host',default='127.0.0.1')
    serve.add_argument('--port',type=int,default=8785)
    serve.add_argument('--seed-synthetic',action='store_true')
    for name in ['backup','restore']:
        sub=subs.add_parser(name);sub.add_argument('--source',type=Path,required=True);sub.add_argument('--destination',type=Path,required=True)
    args=parser.parse_args(argv)
    if args.command=='backup':
        print(json.dumps(backup_state(args.source,args.destination)));return
    if args.command=='restore':
        print(json.dumps(restore_state(args.source,args.destination)));return
    if args.host!='127.0.0.1':
        raise SystemExit('Only loopback binding is authorized in phase05')
    app=App(args.state_root,args.seed_synthetic)
    server=LoopbackServer((args.host,args.port),Handler)
    server.daemon_threads=True
    server.app=app
    info={'pid':os.getpid(),'base_url':'http://127.0.0.1:'+str(server.server_port),'state_root':app.root.as_posix(),'schema':'phase05-http-v1','synthetic_only':True,'implementation_sha256':app.implementation_sha256}
    (app.root/'process.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf8')
    print(json.dumps({'pid':info['pid'],'base_url':info['base_url'],'synthetic_only':True}),flush=True)
    try:
        server.serve_forever()
    finally:
        server.server_close()


if __name__=='__main__':
    main()

