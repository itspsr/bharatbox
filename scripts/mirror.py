"""Run periodically against an already initialized, encrypted restic repository."""
import argparse
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import tempfile

def mirror(data, drive, expected):
    data, drive = data.resolve(strict=True), drive.resolve(strict=True)
    if not drive.is_mount() or drive.stat().st_dev == data.stat().st_dev:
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
        subprocess.run(cmd+["check"],check=True)

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("data",type=Path)
    parser.add_argument("drive",type=Path)
    parser.add_argument("repository_id")
    args=parser.parse_args()
    mirror(args.data,args.drive,args.repository_id)
