"""Run periodically against an already initialized, encrypted restic repository."""
import argparse
from contextlib import contextmanager
import json
import hashlib
import time
import shutil
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import tempfile

def repository(data, drive, expected):
    data, drive = data.resolve(), drive.resolve(strict=True)
    if not drive.is_mount() or (data.exists() and drive.stat().st_dev == data.stat().st_dev):
        raise ValueError("Select a separate mounted backup drive")
    marker = drive / ".bharatbox-drive.json"
    if not marker.is_file() or marker.is_symlink():
        raise ValueError("Backup drive marker missing")
    if json.loads(marker.read_text()) != {"repository": expected} or not re.fullmatch("[a-f0-9]{64}", expected):
        raise ValueError("Unexpected drive")
    repo = drive / "bharatbox-backup"
    if repo.is_symlink() or not repo.is_dir():
        raise ValueError("Initialize restic on the backup drive first")
    key = Path(os.environ["RESTIC_PASSWORD_FILE"]).resolve(strict=True)
    if key.is_relative_to(drive) or key.is_relative_to(data):
        raise ValueError("Keep the recovery password separate")
    cmd = ["restic", "-r", str(repo)]
    if json.loads(subprocess.check_output(cmd+["cat","config"]))["id"] != expected:
        raise ValueError("Unexpected repository")
    return cmd


def verify(directory):
    database = directory / 'photos.sqlite'
    if database.is_symlink() or not database.is_file():
        raise ValueError("Missing snapshot")
    db = sqlite3.connect(database.as_uri()+"?mode=ro&immutable=1",uri=True)
    try:
        db.execute("PRAGMA trusted_schema=OFF")
        if db.execute("PRAGMA integrity_check").fetchone()!=("ok",):
            raise ValueError("Database damaged")
        for digest,size in db.execute("SELECT hash,size FROM photos"):
            if not re.fullmatch("[a-f0-9]{64}",digest):
                raise ValueError("Unexpected path")
            file=directory/digest
            if file.is_symlink() or file.stat().st_size!=size:
                raise ValueError("Unexpected file")
            with file.open("rb") as handle:
                h=hashlib.sha256()
                for part in iter(lambda: handle.read(1048576), b""):
                    h.update(part)
                if h.hexdigest()!=digest:
                    raise ValueError("Checksum mismatch")
    finally:
        db.close()


@contextmanager
def restore_stage(target, expected, snapshot, resume):
    if not resume:
        with tempfile.TemporaryDirectory(dir=target.parent) as directory:
            yield directory
        return
    if os.name != 'posix':
        raise ValueError("Private staging requires POSIX permissions")
    import fcntl
    private=target.with_name('.'+target.name+'.restore')
    private.mkdir(mode=0o700,exist_ok=True)
    fd=os.open(private,os.O_DIRECTORY|os.O_NOFOLLOW)
    try:
        meta=os.fstat(fd)
        if meta.st_uid!=os.getuid() or meta.st_mode & 0o077:
            raise ValueError("Choose a private recovery folder")
        fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
        state=private/'progress.json'
        work=private/'files'
        identity=dict(repository=expected,snapshot=snapshot,destination=str(target))
        if not state.exists():
            if any(private.iterdir()):
                raise ValueError("Unknown recovery folder")
            with state.open('x') as out:
                json.dump(identity,out)
                out.flush()
                os.fsync(out.fileno())
            os.fsync(fd)
        if state.is_symlink() or json.loads(state.read_text())!=identity:
            raise ValueError("Choose the original recovery snapshot")
        work.mkdir(exist_ok=True)
        if work.is_symlink() or any(p.is_symlink() or (not p.is_dir() and
                (not p.is_file() or p.stat().st_nlink!=1)) for p in work.rglob('*')):
            raise ValueError("Unexpected recovery entry")
        yield str(work)
        if work.exists():
            shutil.rmtree(work)
        state.unlink()
        private.rmdir()
    finally:
        os.close(fd)


def restore(data,drive,expected,target,snapshot,*,resume=False):
    cmd=repository(data,drive,expected)
    if not re.fullmatch("[0-9a-f]{64}",snapshot):
        raise ValueError("Select an exact snapshot")
    target=target.absolute()
    if target.exists() or target.is_symlink() or target.resolve().is_relative_to(drive.resolve()):
        raise ValueError("Choose a new folder outside the backup drive")
    with restore_stage(target,expected,snapshot,resume) as tmp:
        work=Path(tmp)
        subprocess.run(cmd+["restore",snapshot,"--target",tmp,"--verify"],check=True)
        if any(p.is_symlink() for p in work.rglob("*")):
            raise ValueError("Unexpected link")
        database,=work.rglob("photos.sqlite")
        for file in work.rglob("*"):
            if file.is_file() and re.fullmatch("[a-f0-9]{64}",file.name) and file.parent!=database.parent:
                if (database.parent/file.name).exists():
                    raise ValueError("Ambiguous snapshot")
                shutil.move(file,database.parent)
        verify(database.parent)
        if target.exists() or target.is_symlink():
            raise FileExistsError()
        database.parent.rename(target)


def mirror(data,drive,expected):
    cmd=repository(data,drive,expected)
    data=data.resolve(strict=True)
    with tempfile.TemporaryDirectory() as tmp:
        snapshot = Path(tmp) / "photos.sqlite"
        source = sqlite3.connect((data/"photos.sqlite").as_uri()+"?mode=ro", uri=True)
        dest = sqlite3.connect(snapshot)
        source.backup(dest)
        names = [row[0] for row in dest.execute("SELECT hash FROM photos")]
        dest.close()
        source.close()
        for name in names:
            if not re.fullmatch("[a-f0-9]{64}",name) or (data/name).is_symlink() or not (data/name).is_file():
                raise ValueError("Missing photo or unexpected path")
        paths = [snapshot]+[data/name for name in names]
        subprocess.run(cmd+["backup","--tag","portable","--files-from-raw","-"],
                       input=b"".join(os.fsencode(p)+b"\0" for p in paths),check=True)
        subprocess.run(cmd+["check","--read-data"],check=True)

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("data",type=Path)
    parser.add_argument("drive",type=Path)
    parser.add_argument("repository_id")
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument("--watch",action="store_true")
    mode.add_argument("--restore",type=Path)
    parser.add_argument("--snapshot")
    parser.add_argument("--resume",action="store_true",help="Keep partial plaintext in a private local folder for restic retries")
    args=parser.parse_args()
    if args.restore:
        restore(args.data,args.drive,args.repository_id,args.restore,args.snapshot or "",resume=args.resume)
    elif args.watch:
        attached=False
        while True:
            present=args.drive.is_mount()
            if present and not attached:
                mirror(args.data,args.drive,args.repository_id)
                print("Backup check ho gaya",time.strftime("%Y-%m-%d %H:%M"),flush=True)
            attached=present
            time.sleep(10)
    else:
        mirror(args.data,args.drive,args.repository_id)
