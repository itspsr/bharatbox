import os
from pathlib import Path
import shutil
import subprocess as sp
import sys
import tempfile
import unittest
from unittest.mock import patch
from host import Host, encrypt, mount


class HostTests(unittest.TestCase):
    def test_mount(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            first = Host(root, 4)
            self.assertEqual(first.project, Host(root, 4).project)
            self.assertEqual(first.env()['DEFAULT_QUOTA_GIB'], '4')
            self.assertIn('desktop/archive.yaml', first.command('run', archive=True))
            with self.assertRaises(ValueError):
                Host(root, 1, root)
            with self.assertRaises(ValueError):
                Host(root, 0)
            (root/'BharatBox/volume.id').write_text('a'*32)
            with self.assertRaises(ValueError):
                first.start()

    def test_foreign_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)/'BharatBox'
            folder.mkdir()
            (folder/'photo.jpg').touch()
            with self.assertRaises(ValueError):
                mount(Path(tmp), True)

    @unittest.skipUnless(shutil.which('gpg'), 'GnuPG needed')
    def test_backup_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, **({} if os.name=="nt" else {"GNUPGHOME":tmp})):
            key = Path(tmp)/'key'
            key.write_text('a'*64)
            dest = Path(tmp)/'photo.gpg'
            with sp.Popen([sys.executable, '-c', 'print("example")'], stdout=sp.PIPE) as p:
                encrypt(p, dest, key)
            self.assertEqual(sp.check_output(['gpg','--no-autostart','--batch','--pinentry-mode','loopback',
                             '--passphrase-file',key.as_posix(),'--decrypt',dest.as_posix()]).strip(), b'example')
            with sp.Popen([sys.executable, '-c', 'print("bad");exit(1)'], stdout=sp.PIPE) as p:
                with self.assertRaises(RuntimeError):
                    encrypt(p, Path(tmp)/'bad.gpg', key)
            self.assertFalse((Path(tmp)/'bad.gpg').exists())
