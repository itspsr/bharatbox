import unittest
from sign_candidate import verify


class SigningTests(unittest.TestCase):
    def test_certificate(self):
        report = 'Signer #1 certificate SHA-256 digest: '+'a'*64
        verify(report, 'A'*64)
        for bad in ['', report.replace('a'*64,'b'*64), report+'\n'+report, 'CN=Android Debug\n'+report]:
            with self.assertRaises(ValueError):
                verify(bad,'a'*64)
