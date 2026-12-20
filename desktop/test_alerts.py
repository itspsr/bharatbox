import unittest
from unittest.mock import MagicMock,patch
import alerts


class Alerts(unittest.TestCase):
    def test_webhook_refuses_http_redirect_and_unknown_payload(self):
        with patch('alerts.HTTPSConnection') as connect:
            with self.assertRaises(ValueError):
                alerts.send('Webhook',['http://example.invalid'],'test')
            connect.assert_not_called()
            client=connect.return_value
            client.getresponse.return_value.status=302
            with self.assertRaises(ValueError):
                alerts.send('Webhook',['https://example.invalid'],'test')
            client.request.assert_called_once()
            client.close.assert_called_once()
            with self.assertRaises(KeyError):
                alerts.send('Webhook',['https://example.invalid'],'free text')

    def test_telegram_and_smtp_use_fixed_events(self):
        with patch('alerts.HTTPSConnection') as connect,patch('alerts.smtplib.SMTP_SSL') as smtp:
            connect.return_value.getresponse.return_value.status=200
            alerts.send('Telegram',['1:fixture','1'],'disk')
            self.assertEqual(connect.call_args.args[0],'api.telegram.org')
            alerts.send('Email',['example.invalid','a@example.invalid','','b@example.invalid'],'space')
            smtp.return_value.__enter__.return_value.send_message.assert_called_once()

    def test_failed_test_never_saves_or_exposes_provider_errors(self):
        vault=MagicMock()
        with patch('alerts.store',return_value=vault),patch('alerts.send',side_effect=ValueError('private data')):
            self.assertNotIn('private data',alerts.configure('Webhook',['']))
            vault.set_password.assert_not_called()
