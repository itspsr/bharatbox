import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock,patch
from scripts import health_alerts


class HealthAlerts(unittest.TestCase):
    def test_dedupe_retry_recovery_and_independent_channels(self):
        with tempfile.TemporaryDirectory() as d:
            state=Path(d)/'state.json'
            channels={'Webhook':['fixture'],'Email':['fixture']}
            current={'disk'}
            send=Mock(side_effect=[None,RuntimeError('private URL'),None,None,None])
            run=lambda now:health_alerts.dispatch(state,channels,read=lambda:current,send=send,now=now)
            self.assertEqual(run(1000),(1,1))
            self.assertEqual(run(1299),(0,0))
            self.assertEqual(run(1300),(1,0))
            self.assertNotIn('private',state.read_text())
            current.clear()
            self.assertEqual(run(1310),(0,0))
            self.assertEqual(json.loads(state.read_text()),{})
            current.add('disk')
            self.assertEqual(run(1320),(2,0))
            self.assertEqual(run(1321),(0,0))
            self.assertEqual(send.call_count,5)

    def test_opt_in_test_and_invalid_config(self):
        with tempfile.TemporaryDirectory() as d:
            state=Path(d)/'state.json'
            send=Mock()
            self.assertEqual(health_alerts.dispatch(state,{},send=send),(0,0))
            with patch.dict(os.environ,{'BB_ALERT_TELEGRAM_TOKEN':'test'},clear=True):
                with self.assertRaises(ValueError):
                    health_alerts.providers()
            with patch.dict(os.environ,{'BB_ALERT_HTTPS_WEBHOOK':'https://example.invalid'},clear=True):
                channels=health_alerts.providers()
            self.assertEqual(health_alerts.dispatch(state,channels,send=send,test=True),(1,0))
            self.assertFalse(state.exists())
            send.assert_called_once_with('Webhook',['https://example.invalid'],'test')

    def test_health_unavailable(self):
        with patch.object(health_alerts.subprocess,'check_output',side_effect=OSError('private')):
            self.assertEqual(health_alerts.health(),{'unavailable'})
        with patch.object(health_alerts.subprocess,'check_output',return_value=b'["space","queue"]'):
            self.assertEqual(health_alerts.health(),{'space','queue'})
