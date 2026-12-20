"""Offline update for a stopped, privately owned portable folder."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

def digest(path):
    h=hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda:stream.read(1048576),b''):
            h.update(block)
    return h.hexdigest()

def smoke(path):
    with tempfile.TemporaryDirectory() as data:
        subprocess.run([str(path)],env=dict(os.environ,BB_TEST='1',BB_SMOKE='1',BB_DATA=data),
                       timeout=60,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)

def update(installed,candidate,expected):
    if installed.is_symlink() or candidate.is_symlink() or not installed.is_file() or not candidate.is_file():
        raise ValueError('Use regular files')
    installed=installed.resolve()
    data=installed.parent/'bharatbox_data'
    if data.is_symlink() or not data.is_dir() or not (data/'photos.sqlite').is_file():
        raise ValueError('Select the portable folder')
    if digest(candidate)!=expected:
        raise ValueError('Unexpected package')
    if any(p.is_symlink() for p in data.rglob('*')):
        raise ValueError('Unexpected link')
    snapshot=installed.parent/('backup-'+str(time.time_ns()))
    snapshot.mkdir(mode=0o700)
    saved=snapshot/installed.name
    shutil.copy2(installed,saved)
    shutil.copytree(data,snapshot/data.name)
    for source in [installed,*data.rglob('*')]:
        if source.is_file() and digest(snapshot/source.relative_to(installed.parent))!=digest(source):
            raise ValueError('Backup mismatch')
    with tempfile.TemporaryDirectory(dir=installed.parent) as work:
        new=Path(work)/installed.name
        shutil.copy2(candidate,new)
        new.chmod(0o700)
        if digest(new)!=expected:
            raise ValueError('Changed package')
        os.replace(new,installed)
        try:
            smoke(installed)
        except BaseException:
            shutil.copy2(saved,new)
            os.replace(new,installed)
            import alerts
            alerts.notify("rollback")
            raise
    import alerts
    alerts.notify("update")
    return snapshot
