"""Verify a checked-out public content version and stage it in a new directory."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import tarfile
import tempfile

DATA_FILES = {
    "build/v3-phase07/data/catalog.json",
    "build/v3-phase07/data/editor-difficulty.json",
    "build/v3-phase07/assets/asset-map.json",
    "v3/candidate/web/preset-papers.json",
    "v3/candidate/exam-blueprints.json",
    "v3/candidate/option-projections.json",
}

def fingerprint(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def verified(path, row):
    if not path.is_file() or path.is_symlink() or path.stat().st_size != row["bytes"] or fingerprint(path) != row["sha256"]:
        raise ValueError(f"Invalid release member: {path.name}")

def member_path(name):
    parts = PurePosixPath(name).parts
    if name in DATA_FILES:
        return
    if len(parts) != 6 or parts[:4] != ("build","v3-phase07","assets","blobs"):
        raise ValueError("Unexpected content member")
    bucket, leaf=parts[4:]
    if not re.fullmatch("[0-9a-f]{64}", leaf) or bucket!=leaf[:2]:
        raise ValueError("Unexpected asset address")

def stage(release, destination):
    if destination.exists():
        raise FileExistsError(destination)
    manifest=json.loads((release/"MANIFEST.json").read_bytes())
    if manifest["format"]!="shiji-versioned-public-content-v1":
        raise ValueError("Unknown release format")
    rows={r["path"]:r for r in manifest["members"]}
    if len(rows)!=len(manifest["members"]) or not DATA_FILES<=rows.keys():
        raise ValueError("Incomplete or duplicate release manifest")
    for name in rows: member_path(name)
    destination.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".shiji-stage-",dir=destination.parent) as tmp:
        scratch=Path(tmp)
        archive=scratch/"public.tar.gz"
        with archive.open("wb") as stream:
            for i, row in enumerate(manifest["parts"],1):
                p=release/f"public.tar.gz.part{i:02d}"
                if row["file"]!=p.name:
                    raise ValueError("Invalid part order")
                verified(p,row)
                with p.open("rb") as part: shutil.copyfileobj(part,stream)
        if fingerprint(archive)!=manifest["archive_sha256"]:
            raise ValueError("Combined archive hash mismatch")
        target=scratch/"payload"; target.mkdir()
        with tarfile.open(archive) as tar:
            members=tar.getmembers()
            if len(members)!=len(rows) or {m.name for m in members}!=rows.keys():
                raise ValueError("Archive members differ from manifest")
            if any(not m.isfile() or m.size!=rows[m.name]["bytes"] for m in members):
                raise ValueError("Archive contains unsafe member")
            tar.extractall(target,filter="data")
        for name,r in rows.items(): verified(target/name,r)
        if destination.exists():
            raise FileExistsError(destination)
        target.rename(destination)
    return {"version":manifest["version"],"members":len(rows),"questions":manifest["questions"],"archive_sha256":manifest["archive_sha256"]}

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release",type=Path)
    parser.add_argument("destination",type=Path)
    args=parser.parse_args()
    print(json.dumps(stage(args.release,args.destination)))
