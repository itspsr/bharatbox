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
                    restore(root/'live',root/'disk',digest,target,digest)
                self.assertFalse(target.exists())
                payload=b'photo'
                restore(root/'live',root/'disk',digest,target,digest)
                self.assertEqual((target/digest).read_bytes(),payload)
                with self.assertRaises(ValueError):
                    restore(root/'live',root/'disk',digest,target,digest)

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
                args=(base/'live',base/'disk',digest,dest)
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
                # Selective restore reads only the catalogue and chosen object.
                from contextlib import contextmanager
                import io
                @contextmanager
                def index(*_):
                    db=sqlite3.connect(':memory:')
                    try:
                        db.execute('CREATE TABLE photos(hash TEXT,name TEXT,size INTEGER)')
                        db.execute('INSERT INTO photos VALUES(?,?,?)',(digest,name,len(image)))
                        yield db,lambda _:io.BytesIO(image)
                    finally:
                        db.close()
                with patch('scripts.mirror.snapshot_index',index):
                    selection(*args,snapshot,name,folder=dest,chosen={digest})
                self.assertEqual((dest/name).read_bytes(),image)
                self.assertEqual(original.read_bytes(),image)

    def test_selective_stream_reads_only_selected_file_and_resumes_after_dump_failure(self):
        import json
        import sys
        from desktop.family import selection
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            out=root/'out'
            out.mkdir()
            fixture=root/'fixture'
            fixture.mkdir()
            data=b'a'*1048576+b'last'
            digest=hashlib.sha256(data).hexdigest()
            other=hashlib.sha256(b'not requested').hexdigest()
            db=sqlite3.connect(fixture/'photos.sqlite')
            db.execute('CREATE TABLE photos(hash TEXT,name TEXT,size INTEGER)')
            db.executemany('INSERT INTO photos VALUES(?,?,?)',[(digest,'Photo.jpg',len(data)),(other,'Other.jpg',13)])
            db.commit()
            db.close()
            (fixture/digest).write_bytes(data)
            (fixture/other).write_bytes(b'not requested')
            (fixture/'keys.json').write_text(json.dumps([digest,other]))
            (fixture/'interrupt').touch()
            # Subprocess fixture mimics restic's JSON node listing and binary
            # dump. It records actual command calls and aborts the first dump
            # after one full chunk, so no real backup drive is needed.
            stub=root/'restic_stub.py'
            stub.write_text('''import json,sys
from pathlib import Path
root=Path(sys.argv[1]); args=sys.argv[2:]
with (root/'calls').open('a') as log: log.write(json.dumps(args)+'\\n')
if args[0]=='ls':
    print(json.dumps({'struct_type':'snapshot'}))
    for name in ['photos.sqlite',*json.loads((root/'keys.json').read_text())]:
        print(json.dumps({'struct_type':'node','type':'file','path':'/library/'+name,'name':name}))
elif args[0]=='dump':
    name=args[2].rsplit('/',1)[-1]
    payload=(root/name).read_bytes()
    if name!='photos.sqlite' and (root/'interrupt').exists():
        sys.stdout.buffer.write(payload[:1048576]); sys.stdout.flush();sys.exit(1)
    sys.stdout.buffer.write(payload)
else:
    sys.exit(2)
''')
            existing=out/'Photo.jpg'
            existing.write_bytes(b'keep me')
            args=(root/'live',root/'drive','a'*64,'b'*64,'')
            with patch('scripts.mirror.repository',return_value=[sys.executable,str(stub),str(fixture)]):
                self.assertEqual(len(selection(*args)),2)
                calls=[json.loads(line) for line in (fixture/'calls').read_text().splitlines()]
                self.assertEqual([c[0] for c in calls],['ls','dump'])
                self.assertTrue(calls[1][-1].endswith('/photos.sqlite'))
                with self.assertRaises(ValueError):
                    selection(*args,folder=out,policy='overwrite',chosen={digest},resume=True)
                self.assertEqual(existing.read_bytes(),b'keep me')
                part=next(out.glob('*.part'))
                self.assertEqual(part.read_bytes(),data[:1048576])
                (fixture/'interrupt').unlink()
                result=selection(*args,folder=out,policy='overwrite',chosen={digest},resume=True)
                self.assertIn('SHA-256 matched',result)
                self.assertEqual(existing.read_bytes(),data)
                self.assertFalse(part.exists())
                calls=[json.loads(line) for line in (fixture/'calls').read_text().splitlines()]
                self.assertTrue(all(other not in call[-1] for call in calls))

    def test_full_restore_rejects_destination_under_live_library(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            live=root/'live'
            live.mkdir()
            with patch('scripts.mirror.repository',return_value=['restic']),patch('scripts.mirror.subprocess.run') as run:
                with self.assertRaisesRegex(ValueError,'live library'):
                    restore(live,root/'drive','a'*64,live/'new','b'*64)
                run.assert_not_called()
                self.assertEqual(list(live.iterdir()),[])
