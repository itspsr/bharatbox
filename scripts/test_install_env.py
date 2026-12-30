import os
from pathlib import Path
import tempfile
import unittest
from scripts.install_env import configure

class Configure(unittest.TestCase):
    def test_new_config_and_idempotence(self):
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/'.env'
            self.assertTrue(configure(path,'http://localhost:8080','local','',False))
            first=path.read_bytes()
            self.assertEqual(path.stat().st_mode & 0o777,0o600)
            values=dict(line.split('=',1) for line in first.decode().splitlines())
            self.assertEqual(len({values[k] for k in ('DB_PASSWORD','S3_PASSWORD','AUTH_ENCRYPTION_KEY')}),3)
            self.assertTrue(all(len(values[k])==64 for k in ('DB_PASSWORD','S3_PASSWORD','AUTH_ENCRYPTION_KEY')))
            self.assertFalse(configure(path,'http://localhost:8080','local','',False))
            self.assertEqual(path.read_bytes(),first)
            with self.assertRaises(ValueError): configure(path,'https://other.example','caddy','other.example',False)
    def test_existing_volumes_preserve_generated_credentials(self):
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/'.env'
            configure(path,'http://localhost:8080','local','',True)
            values=dict(line.split('=',1) for line in path.read_text().splitlines())
            self.assertTrue(all(values[k]=='' for k in ('DB_PASSWORD','S3_PASSWORD','AUTH_ENCRYPTION_KEY')))
    def test_refuses_symlink_and_invalid_config(self):
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/'.env';other=Path(root)/'other';other.write_text('original')
            path.symlink_to(other)
            with self.assertRaises(ValueError): configure(path,'http://localhost:8080','local','',False)
            self.assertEqual(other.read_text(),'original')
            with self.assertRaises(ValueError): configure(Path(root)/'new','https://box.example\nX=1','caddy','box.example',False)


    def test_storage_layout_is_fresh_only_and_immutable(self):
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/'.env'
            db=Path(root)/'db'; data=Path(root)/'files'
            db.mkdir();data.mkdir()
            with self.assertRaises(ValueError):
                configure(path,'http://localhost:8080','local','',True,str(db),str(data))
            self.assertFalse(path.exists())
            with self.assertRaises(ValueError):
                configure(path,'http://localhost:8080','local','',False,str(db),str(db))
            (db/'existing').write_text('preserve')
            with self.assertRaises(ValueError):
                configure(path,'http://localhost:8080','local','',False,str(db),str(data))
            (db/'existing').unlink()
            self.assertTrue(configure(path,'http://localhost:8080','local','',False,str(db),str(data)))
            (db/'existing').write_text('preserve')
            first=path.read_bytes()
            self.assertFalse(configure(path,'http://localhost:8080','local','',True,str(db),str(data)))
            with self.assertRaises(ValueError):
                configure(path,'http://localhost:8080','local','',True)
            self.assertEqual(path.read_bytes(),first)
            self.assertEqual((db/'existing').read_text(),'preserve')
