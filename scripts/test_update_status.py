from datetime import datetime, timezone, timedelta
from pathlib import Path
import json
import tempfile
import unittest
from unittest.mock import patch
from scripts import update_status as u


class UpdateStatus(unittest.TestCase):
    def test_semver(self):
        self.assertLess(u.version('3.1.0-beta.2'),u.version('3.1.0-beta.11'))
        self.assertLess(u.version('3.1.0-rc.1'),u.version('3.1.0'))
        self.assertEqual(u.version('v3.1.0+build'),u.version('3.1.0'))
        self.assertIsNone(u.version('3.1.0-beta.01'))
        self.assertIsNone(u.version('../3.1.0'))

    def test_opt_in_cached_stable_and_beta(self):
        now=datetime.now(timezone.utc)
        with tempfile.TemporaryDirectory() as root:
            report=Path(root)/'update.json'
            feed=[{'tag_name':'v4.0.0','draft':True,'prerelease':False},
                  {'tag_name':'v3.2.0-beta.2','draft':False,'prerelease':True},
                  {'tag_name':'v3.1.0','draft':False,'prerelease':False}]
            with patch.object(u,'installed',return_value='3.1.0'),patch.object(u,'published',return_value=feed) as upstream:
                self.assertEqual(u.check(report,'stable',now),'current')
                self.assertEqual(u.check(report,'stable',now+timedelta(hours=1)),'not-due')
                self.assertEqual(upstream.call_count,1)
                self.assertEqual(u.check(report,'beta',now+timedelta(days=1)),'available')
                self.assertEqual(json.loads(report.read_text())['latest'],'3.2.0-beta.2')

    def test_unavailable_has_no_private_error(self):
        with tempfile.TemporaryDirectory() as root:
            report=Path(root)/'update.json'
            with patch.object(u,'installed',return_value='3.1.0'),patch.object(u,'published',side_effect=OSError('private details')):
                self.assertEqual(u.check(report),'unavailable')
                self.assertNotIn('private',report.read_text())
