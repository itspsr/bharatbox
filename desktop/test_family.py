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
