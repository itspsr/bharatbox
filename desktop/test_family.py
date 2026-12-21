import unittest
from unittest.mock import patch
from family import alarm,remote

class Family(unittest.TestCase):
    def test_alerts(self):
        self.assertIn('backup',alarm(10**11,10**12,'Failed',25))
        self.assertIn('backup',alarm(10**11,10**12,None,60))
        self.assertIn('Jagah',alarm(400,10**12,None,None))
        self.assertEqual('',alarm(10**11,10**12,'Passed',20))

    def test_fail_closed(self):
        connected='{"Self":{"DNSName":"machine.lab.ts.net."},"BackendState":"Running"}'
        for existing in ['{}','{"AllowFunnel":{"host":true}}','{"TCP":{"443":{}}}']:
            with patch('family.ts',side_effect=[connected,existing]) as cmd,patch('family.private_server',return_value=False):
                with self.assertRaises(ValueError):
                    remote('on')
                self.assertEqual(cmd.call_count,2)

class MarkerTest(unittest.TestCase):
    def test_marker_does_not_replace_backup_or_follow_symlinks(self):
        from volume_agent import enroll,matches,MARKER
        from pathlib import Path
        import tempfile
        with tempfile.TemporaryDirectory() as tmp,patch.object(Path,'is_mount',return_value=True):
            disk=Path(tmp)
            expected=enroll(disk)
            self.assertTrue(matches(disk,expected))
            with self.assertRaises(FileExistsError):
                enroll(disk)
            self.assertFalse(matches(disk,'wrong'))
            (disk/MARKER).write_text('{"repository":"backup"}')
            self.assertFalse(matches(disk,expected))

class Update(unittest.TestCase):
    @patch("alerts.notify", lambda *_: None)
    def test_rollback_on_failed_health_check(self):
        import tempfile
        from update_portable import update,digest
        from pathlib import Path
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)
            data=folder/'bharatbox_data'
            data.mkdir()
            (data/'photos.sqlite').write_bytes(b'sample')
            old,new=folder/'old',folder/'new'
            old.write_bytes(b'old')
            new.write_bytes(b'new')
            with patch('update_portable.smoke',side_effect=RuntimeError()):
                with self.assertRaises(RuntimeError):
                    update(old,new,digest(new))
            self.assertEqual(old.read_bytes(),b'old')
            self.assertEqual((data/'photos.sqlite').read_bytes(),b'sample')
            with patch('update_portable.smoke'):
                snapshot=update(old,new,digest(new))
            self.assertEqual((snapshot/'old').read_bytes(),b'old')
            self.assertEqual(old.read_bytes(),b'new')

class Selective(unittest.TestCase):
    def test_conflicts(self):
        import sqlite3, tempfile, hashlib
        from pathlib import Path
        from family import selection
        key=hashlib.sha256(b'file').hexdigest()
        def restore(data,disk,expected,stage,snapshot):
            stage.mkdir()
            with sqlite3.connect(stage/'photos.sqlite') as db:
                db.execute('CREATE TABLE photos(hash,name,size)')
                db.execute('INSERT INTO photos VALUES(?,?,?)',(key,'Goa.jpg',4))
            db.close()
            (stage/key).write_bytes(b'file')
        with tempfile.TemporaryDirectory() as folder,patch('scripts.mirror.restore',restore):
            dest=Path(folder)
            args=(dest/'data',dest/'disk','id','snap','goa')
            self.assertEqual(selection(*args),[(key,'Goa.jpg',4)])
            first=dest/'Goa.jpg'
            first.write_bytes(b'old')
            for mode in ('skip','both','overwrite'):
                selection(*args,dest,mode,{key})
                self.assertEqual(first.read_bytes(),b'file' if mode=='overwrite' else b'old')
            self.assertEqual(len(list(dest.glob('*.jpg'))),2)

    def test_native_watchers(self):
        from volume_agent import event_command
        for name,tool in [('linux','udevadm'),('darwin','diskutil'),('win32','powershell.exe')]:
            self.assertEqual(event_command(name)[0],tool)
        self.assertIsNone(event_command('other'))

    def test_restore_keeps_path_separator_filename_inside_destination(self):
        import sqlite3, tempfile, hashlib
        from pathlib import Path
        from family import selection
        key=hashlib.sha256(b'payload').hexdigest()
        def restore(data,disk,expected,stage,snapshot):
            stage.mkdir()
            with sqlite3.connect(stage/'photos.sqlite') as db:
                db.execute('CREATE TABLE photos(hash,name,size)')
                db.execute('INSERT INTO photos VALUES(?,?,?)',(key,'../../escape/clip.jpg',7))
            db.close()
            (stage/key).write_bytes(b'payload')
        with tempfile.TemporaryDirectory() as folder,patch('scripts.mirror.restore',restore):
            root=Path(folder)
            dest=root/'out'
            dest.mkdir()
            selection(root/'data',root/'disk','id','snap','clip',dest,'skip',{key})
            files=list(dest.iterdir())
            self.assertEqual(len(files),1)
            self.assertEqual(files[0].resolve().parent,dest.resolve())
            self.assertNotIn('/',files[0].name)
            self.assertNotIn('\\',files[0].name)
            self.assertFalse((root/'escape').exists())

    def test_select_older_snapshot(self):
        from family import snapshots,selection
        import json
        old,new='a'*64,'b'*64
        records=[dict(time='2025-01-01',id=old),dict(time='2026-01-01',id=new)]
        with patch('scripts.mirror.repository',return_value=['restic']),patch('family.subprocess.check_output',return_value=json.dumps(records)):
            versions=snapshots('source','drive','id')
        self.assertEqual([v[1] for v in versions],[new,old])
        with patch('scripts.mirror.restore',side_effect=InterruptedError) as restore:
            with self.assertRaises(InterruptedError):
                selection('source','drive','id',versions[1][1],'')
            self.assertEqual(restore.call_args.args[-1],old)

    def test_export_retry_validates_prefix_and_preserves_original(self):
        from family import restore_file
        import hashlib,tempfile
        from pathlib import Path
        with tempfile.TemporaryDirectory() as temp:
            src=Path(temp)/'photo'
            dst=Path(temp)/'restored'
            src.write_bytes(b'a'*1048576+b'last')
            digest=hashlib.sha256(src.read_bytes()).hexdigest()
            dst.write_bytes(b'original')
            def unplug(*args):raise InterruptedError()
            with self.assertRaises(InterruptedError):
                restore_file(src,dst,digest,src.stat().st_size,True,on_chunk=unplug)
            self.assertEqual(dst.read_bytes(),b'original')
            part=next(Path(temp).glob('*.part'))
            part.write_bytes(b'damaged')
            with self.assertRaises(ValueError):restore_file(src,dst,digest,src.stat().st_size,True)
            self.assertEqual(dst.read_bytes(),b'original')
            part.write_bytes(b'a'*1048576)
            writes=[]
            restore_file(src,dst,digest,src.stat().st_size,True,on_chunk=lambda *args:writes.append(args))
            self.assertEqual(writes,[(1048576,4)])
            self.assertEqual(src.read_bytes(),dst.read_bytes())
            self.assertFalse(part.exists())
