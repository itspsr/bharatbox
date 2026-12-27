from datetime import datetime,timedelta,timezone
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from scripts.backup import schedule


class Schedule(unittest.TestCase):
    def test_daily_weekly_and_retry(self):
        with tempfile.TemporaryDirectory() as d, patch.object(schedule,'validate_destination'), \
                patch.object(schedule.online,'backup') as backup, patch.object(schedule.online,'restic') as check:
            report=Path(d)/'backup.json'
            now=datetime(2026,1,1,tzinfo=timezone.utc)
            self.assertEqual(schedule.run(report,now=now),'success')
            self.assertEqual(schedule.run(report,now=now+timedelta(hours=1)),'not-due')
            self.assertEqual(schedule.run(report,now=now+timedelta(days=1)),'success')
            self.assertEqual(backup.call_count,2)
            self.assertEqual(check.call_count,1)
            backup.side_effect=ValueError('private provider error')
            self.assertEqual(schedule.run(report,now=now+timedelta(days=2)),'failed')
            state=json.loads(report.read_text())
            self.assertEqual(state['lastSuccess'],schedule.stamp(now+timedelta(days=1)))
            self.assertNotIn('private',report.read_text())
            backup.side_effect=None
            self.assertEqual(schedule.run(report,now=now+timedelta(days=7)),'success')
            self.assertEqual(check.call_count,2)
            self.assertEqual(schedule.run(report,force=True,now=now+timedelta(days=7,hours=1)),'success')

    def test_missing_mount_and_lock(self):
        import fcntl
        import os
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            credential=root/'password'
            credential.touch()
            with patch.dict(os.environ,RESTIC_REPOSITORY=str(root/'repo'),RESTIC_PASSWORD_FILE=str(credential)):
                with self.assertRaises(ValueError):
                    schedule.validate_destination(root)
            report=root/'backup.json'
            with (root/'.workspace-backup.lock').open('w') as lock:
                fcntl.flock(lock,fcntl.LOCK_EX)
                self.assertEqual(schedule.run(report),'busy')
                self.assertFalse(report.exists())
