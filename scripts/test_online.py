import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from uuid import uuid4
from scripts.backup import online, schedule


class Online(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.base=Path(t.name)
        self.uid=str(uuid4())
        def snapshot(folder):
            (folder/'workspace.dump').write_bytes(b'synthetic SQL fixture')
            (folder/'catalog.jsonl').write_text(json.dumps([self.uid,'item',5])+'\n')
        mock=patch.object(online,'consistent_dump',snapshot)
        mock.start()
        self.addCleanup(mock.stop)

    def test_missing_bytes_stop_before_backup(self):
        with patch.object(online,'fetch',lambda k,path:path.write_bytes(b'four')),patch.object(online,'restic') as cmd:
            with self.assertRaises(ValueError):
                online.backup()
            cmd.assert_not_called()

    def test_real_repository_roundtrip(self):
        secret=self.base/'local'
        secret.write_text(str(uuid4()))
        with patch.dict(os.environ,RESTIC_PASSWORD_FILE=str(secret),RESTIC_REPOSITORY=str(self.base/'repo')),patch.object(
                online,'fetch',lambda key,path:path.write_bytes(b'image')):
            online.restic('init')
            receipt=online.backup()
            online.restic('check','--read-data')
            dest=self.base/'new'
            online.recover(receipt,dest)
            with self.assertRaises(ValueError):
                online.recover(receipt,dest)
            chosen=self.base/'selected'
            online.recover_selected(receipt,chosen,[self.uid])
            self.assertEqual((chosen/self.uid).read_bytes(),b'image')
            self.assertTrue((chosen/'manifest.jsonl').is_file())
            file=dest/'objects'/self.uid
            self.assertEqual(file.read_bytes(),b'image')
            file.write_bytes(b'wrong')
            with self.assertRaises(ValueError):
                online.verify(dest)

    def test_real_online_retention_keeps_two_recent_snapshots(self):
        credential=self.base/'local'
        credential.write_text(str(uuid4()))
        with patch.dict(os.environ,RESTIC_PASSWORD_FILE=str(credential),RESTIC_REPOSITORY=str(self.base/'retention-repo')):
            online.restic('init')
            source=self.base/'fixture-files'
            source.mkdir()
            for hour in (1,2,3):
                (source/'fixture.txt').write_text('fixture '+str(hour))
                online.restic('backup','--tag','bb-workspace-v1','--host','fixture-host',
                    '--time',f'2026-01-01 {hour:02}:00:00','.',cwd=source)
            online.restic('check','--read-data')
            self.assertEqual(schedule.retain((1,1,1)),1)
            remaining=json.loads(online.restic('snapshots','--json','--tag','bb-workspace-v1'))
            self.assertEqual(len(remaining),2)
            online.restic('check','--read-data')
