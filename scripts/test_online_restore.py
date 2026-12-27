import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from uuid import uuid4
from scripts.backup import online, online_restore


class Restore(unittest.TestCase):
    def test_validation_and_existing_project_guard(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            key=root/'private'
            key.write_text('a'*64)
            key.chmod(0o600)
            export=root/'export'
            export.mkdir()
            (export/'objects').mkdir()
            uid=str(uuid4())
            blob=export/'objects'/uid
            blob.write_bytes(b'data')
            (export/'workspace.dump').write_bytes(b'fixture')
            (export/'catalog.jsonl').write_text(json.dumps([uid,uid,4])+'\n')
            (export/'manifest.jsonl').write_text(''.join(json.dumps([str(p.relative_to(export)),online.digest(p)])+'\n'
                for p in (blob,export/'workspace.dump',export/'catalog.jsonl')))
            name='bb-recovery-'+uuid4().hex[:12]
            self.assertEqual(len(online_restore.validate(name,8182,export,key)),64)
            for bad,port in [('bharatbox',8182),(name,8080),(name,99999)]:
                with self.assertRaises(ValueError): online_restore.validate(bad,port,export,key)
            with patch.object(online_restore,'run',return_value=b'existing') as run:
                with self.assertRaises(ValueError): online_restore.restore(name,8182,export,key)
                self.assertEqual(run.call_count,1)
            key.chmod(0o644)
            with self.assertRaises(ValueError): online_restore.validate(name,8182,export,key)
            key.chmod(0o600)
            blob.write_bytes(b'oops')
            with self.assertRaises(ValueError): online_restore.validate(name,8182,export,key)
