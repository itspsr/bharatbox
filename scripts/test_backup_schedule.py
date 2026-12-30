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

    def test_opt_in_retention_requires_integrity_check_and_preserves_two_snapshots(self):
        now=datetime(2026,1,1,tzinfo=timezone.utc)
        old='1'*64
        keep=[{'id':'2'*64},{'id':'3'*64}]
        plan=[{'keep':keep,'remove':[{'id':old}]}]
        with tempfile.TemporaryDirectory() as d,patch.dict('os.environ',{'BB_ONLINE_RETENTION':'7,4,12'}),patch.object(schedule,'validate_destination'),patch.object(schedule.online,'backup'),patch.object(schedule.online,'restic',side_effect=[b'',json.dumps(plan).encode(),b'']) as restic:
            report=Path(d)/'backup.json'
            self.assertEqual(schedule.run(report,now=now),'success')
            self.assertEqual(restic.call_args_list[0].args,('check','--read-data'))
            self.assertIn('--dry-run',restic.call_args_list[1].args)
            self.assertEqual(restic.call_args_list[2].args,('forget',old))
            self.assertEqual(json.loads(report.read_text())['retentionPolicy'],'7,4,12')
            self.assertEqual(schedule.run(report,now=now+timedelta(hours=1)),'not-due')
        with patch.object(schedule.online,'restic',return_value=json.dumps([{'keep':keep[:1],'remove':[{'id':old}]}]).encode()) as restic:
            with self.assertRaises(ValueError):schedule.retain((7,4,12))
            self.assertEqual(restic.call_count,1)
        for bad in ('0,4,12','366,4,12','7,4,12 --prune'):
            with self.assertRaises(ValueError):schedule.retention_policy(bad)

    def test_nightly_slot_retry_delay_and_destination_switch(self):
        start=datetime(2026,1,1,20,tzinfo=timezone.utc)
        with tempfile.TemporaryDirectory() as d,patch.object(schedule,'validate_destination'),patch.object(
                schedule.online,'backup') as backup,patch.object(schedule.online,'restic') as check:
            report=Path(d)/'status.json'
            def run(hours,profile='usb'):
                return schedule.run(report,now=start+timedelta(hours=hours),hour=2,profile=profile)
            self.assertEqual(run(0),'success')
            self.assertEqual(schedule.read_status(report)['nextRun'],'2026-01-02T02:00:00Z')
            self.assertEqual(run(5),'not-due')
            backup.side_effect=ValueError('offline')
            self.assertEqual(run(6),'failed')
            self.assertEqual(run(6.5),'not-due')
            backup.side_effect=None
            self.assertEqual(run(7),'success')
            self.assertEqual(run(8,'s3'),'success')
            self.assertEqual(check.call_count,2)
            self.assertEqual(backup.call_count,4)
            with self.assertRaises(ValueError):schedule.run(report,hour=24)
