"""Isolated restic drill using tmpfs as a simulated removable drive."""
from pathlib import Path
import hashlib
import json
import os
import secrets
import shutil
import sqlite3
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from scripts.mirror import mirror,restore

@unittest.skipUnless(shutil.which('restic') and Path('/dev/shm').is_dir(),'requires restic and tmpfs')
class Media(unittest.TestCase):
    def test_encrypted_snapshot_rejects_wrong_disk_password_and_missing_original(self):
        with tempfile.TemporaryDirectory() as temp,tempfile.TemporaryDirectory(dir='/dev/shm') as disk:
            base,drive=Path(temp),Path(disk)
            data=base/'data'
            data.mkdir()
            if drive.stat().st_dev==data.stat().st_dev:
                self.skipTest('needs separate tmpfs')
            secret=base/'pass'
            secret.write_text(secrets.token_hex(32))
            repo=drive/'bharatbox-backup'
            with patch.dict(os.environ,RESTIC_PASSWORD_FILE=str(secret),RESTIC_CACHE_DIR=str(base/'cache')),patch.object(Path,'is_mount',lambda p:p==drive):
                def run(*args):
                    return subprocess.check_output(['restic','-r',str(repo),*args],stderr=subprocess.DEVNULL)
                run('init')
                expected=json.loads(run('cat','config'))['id']
                marker=drive/'.bharatbox-drive.json'
                payload=b'family sample'
                key=hashlib.sha256(payload).hexdigest()
                db=sqlite3.connect(data/'photos.sqlite')
                db.execute('CREATE TABLE photos(hash TEXT PRIMARY KEY,size INTEGER)')
                db.execute('INSERT INTO photos VALUES (?,?)',(key,len(payload)))
                db.commit()
                db.close()
                marker.write_text(json.dumps({'repository':'0'*64}))
                with self.assertRaises(ValueError):
                    mirror(data,drive,expected)
                marker.write_text(json.dumps({'repository':expected}))
                with self.assertRaises(ValueError):
                    mirror(data,drive,expected)
                (data/key).write_bytes(payload)
                mirror(data,drive,expected)
                snapshot=json.loads(run('snapshots','--json'))[0]['id']
                target=base/'restored'
                secret.rename(base/'saved')
                secret.write_text(secrets.token_hex(32))
                with self.assertRaises(subprocess.CalledProcessError):
                    restore(data,drive,expected,target,snapshot)
                self.assertFalse(target.exists())
                (base/'saved').replace(secret)
                restore(data,drive,expected,target,snapshot)
                self.assertEqual((target/key).read_bytes(),payload)
