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
