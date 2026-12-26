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

    def test_documented_practice_restore(self):
        import base64
        import re
        from desktop.family import backup, selection
        guide=(Path(__file__).resolve().parents[1]/'docs/RECOVERY_DRILL.md').read_text()
        samples=re.findall(r"'(iVBOR[0-9A-Za-z+/=]+)'",guide)
        self.assertEqual(len(samples),2)
        self.assertEqual(*samples)
        image=base64.b64decode(samples[0],validate=True)
        self.assertEqual(len(image),69)
        digest=hashlib.sha256(image).hexdigest()
        self.assertEqual(image[:8],bytes([137,80,78,71,13,10,26,10]))
        self.assertEqual(image[16:24],(1).to_bytes(4,'big')*2)
        import zlib
        self.assertEqual(zlib.decompress(image[41:53]),bytes([0,255,255,255]))
        with tempfile.TemporaryDirectory() as tmp:
            base=Path(tmp)
            practice=base/'test folder'
            practice.mkdir()
            name='sample-drill.png'
            original=practice/name
            original.write_bytes(image)
            def simulate(cmd,check):
                stage=Path(cmd[cmd.index('--target')+1])
                data=stage/'db'
                data.mkdir(parents=True)
                db=sqlite3.connect(data/'photos.sqlite')
                try:
                    db.execute('CREATE TABLE photos(hash TEXT,name TEXT,size INTEGER)')
                    db.execute('INSERT INTO photos VALUES(?,?,?)',(digest,name,len(image)))
                    db.commit()
                finally:
                    db.close()
                (stage/digest).write_bytes(image)
            args=(base/'data',base/'disk','a'*64)
            snapshot='b'*64
            with patch('scripts.mirror.repository',return_value=['restic']), patch(
                    'scripts.mirror.subprocess.check_output',return_value='[{"time":"2026","id":"'+snapshot+'"}]'), patch(
                    'scripts.mirror.subprocess.run',simulate):
                backup(*args,restore_to=practice)
                self.assertEqual((practice/'BharatBox-restored'/digest).read_bytes(),image)
                with self.assertRaises(ValueError):
                    backup(*args,restore_to=practice)
                dest=practice/'recovered'
                dest.mkdir()
                selection(*args,snapshot,name,folder=dest,chosen={digest})
                self.assertEqual((dest/name).read_bytes(),image)
                self.assertEqual(original.read_bytes(),image)
