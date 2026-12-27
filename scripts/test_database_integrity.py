import json
import tempfile
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
from scripts import database_integrity


class Integrity(unittest.TestCase):
    def test_only_allowlisted_summary_and_no_false_success(self):
        with tempfile.TemporaryDirectory() as d:
            report = Path(d) / 'database.json'
            for extension, result, expected in [(b't\n', 0, 'passed'), (b't\n', 1, 'failed'), (b'f\n', 0, 'unavailable')]:
                with patch.object(database_integrity.subprocess, 'run', side_effect=[
                        subprocess.CompletedProcess([],0,extension),
                        subprocess.CompletedProcess([],result,b'private')]) as run:
                    self.assertEqual(database_integrity.check(report), expected)
                    row = json.loads(report.read_text())
                    self.assertEqual(set(row), {'status','checkedAt'})
                    self.assertEqual(row['status'], expected)
                    self.assertEqual(run.call_count, 2 if extension.startswith(b't') else 1)
            with patch.object(database_integrity.subprocess, 'run', side_effect=OSError('private')):
                self.assertEqual(database_integrity.check(report), 'unavailable')

    def test_weekly_schedule(self):
        from datetime import datetime, timezone
        now = datetime(2026, 12, 28, tzinfo=timezone.utc)
        with tempfile.TemporaryDirectory() as d:
            report = Path(d) / 'database.json'
            with patch.object(database_integrity, 'check', return_value='passed') as check:
                self.assertEqual(database_integrity.scheduled_check(report, now), 'passed')
                report.write_text(json.dumps({'checkedAt': '2026-12-25T00:00:00+00:00'}))
                self.assertEqual(database_integrity.scheduled_check(report, now), 'not-due')
                report.write_text(json.dumps({'checkedAt': '2026-12-20T00:00:00+00:00'}))
                self.assertEqual(database_integrity.scheduled_check(report, now), 'passed')
                self.assertEqual(check.call_count, 2)
