import hashlib
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from scripts.mirror import restore

class RestoreTest(unittest.TestCase):
    def test_restore(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            target=root/'restored'
            digest=hashlib.sha256(b'photo').hexdigest()
            def simulate(cmd,check):
                stage=Path(cmd[cmd.index('--target')+1])
                (stage/'db').mkdir()
                db=sqlite3.connect(stage/'db'/'photos.sqlite')
                db.execute('CREATE TABLE photos(hash TEXT,size INTEGER)')
                db.execute('INSERT INTO photos VALUES(?,5)',(digest,))
                db.commit()
                db.close()
                (stage/digest).write_bytes(payload)
            with patch('scripts.mirror.repository',return_value=['restic']),patch('scripts.mirror.subprocess.run',simulate):
                payload=b'wrong'
                with self.assertRaises(ValueError):
                    restore(root,root/'disk',digest,target,digest)
                self.assertFalse(target.exists())
                payload=b'photo'
                restore(root,root/'disk',digest,target,digest)
                self.assertEqual((target/digest).read_bytes(),payload)
                with self.assertRaises(ValueError):
                    restore(root,root/'disk',digest,target,digest)

    def test_resume_after_unplug(self):
        with tempfile.TemporaryDirectory() as root:
            base=Path(root)
            dest=base/'recovery'
            data=b'synthetic'
            digest=hashlib.sha256(data).hexdigest()
            def restic(cmd,check):
                directory=Path(cmd[cmd.index('--target')+1])
                photo=directory/digest
                if not photo.exists():
                    photo.write_bytes(data[:3])
                    raise InterruptedError()
                self.assertEqual(photo.read_bytes(),data[:3])
                with photo.open('ab') as out:
                    out.write(data[3:])
                db=sqlite3.connect(directory/'photos.sqlite')
                db.execute('CREATE TABLE photos(hash TEXT,size INTEGER)')
                db.execute('INSERT INTO photos VALUES(?,?)',(digest,len(data)))
                db.commit()
                db.close()
            with patch('scripts.mirror.repository',return_value=['restic']),patch('scripts.mirror.subprocess.run',restic):
                args=(base,base/'disk',digest,dest)
                with self.assertRaises(InterruptedError):
                    restore(*args,digest,resume=True)
                self.assertFalse(dest.exists())
                with self.assertRaises(ValueError):
                    restore(*args,'b'*64,resume=True)
                restore(*args,digest,resume=True)
                self.assertEqual((dest/digest).read_bytes(),data)
                self.assertFalse((base/'.recovery.restore').exists())
