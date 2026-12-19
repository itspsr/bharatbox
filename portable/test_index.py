import unittest
from portable.index_photos import renewal

class TestDates(unittest.TestCase):
    def test_labels(self):
        self.assertEqual(renewal("Expiry: 29/02/2028"),"2028-02-29")
        self.assertEqual(renewal("समाप्ति 1-2-2029"),"2029-02-01")
        self.assertIsNone(renewal("Expiry: 31/02/2028"))
        self.assertIsNone(renewal("DOB: 01/01/1996"))
