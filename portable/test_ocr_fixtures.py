"""Synthetic fixture order checks; no OCR binary or personal documents needed."""
import unittest

from portable.ocr_benchmark import fixtures


class OCRFixtures(unittest.TestCase):
    def test_all_topics_in_each_style(self):
        expected = [
            'Papa PAN sample', 'Car insurance', 'Goa trip', 'School receipt',
            'Home bill', 'Family photo', 'Train ticket', 'Water bill',
            'Bus pass', 'Reading list', 'House plan', 'Sports day',
            'Annual report', 'Shop receipt', 'Travel plan', 'Music class',
            'Birthday invitation', 'Leave request', 'Exam schedule', 'Electricity bill',
        ]
        cards = list(fixtures())
        self.assertEqual(list(fixtures()), cards)
        self.assertEqual([i for i, _ in cards], list(range(60)))
        for style in range(3):
            group = cards[style * 20:(style + 1) * 20]
            self.assertEqual([lines[1].rsplit(' ', 1)[0] for _, lines in group], expected)
            self.assertEqual([lines[0] for _, lines in group], [lines[0] for _, lines in cards[:20]])
            self.assertEqual(len({lines[0] for _, lines in group}), 20)
            self.assertEqual([int(lines[1].rsplit(' ', 1)[1]) for _, lines in group],
                             [2016 + i // 6 for i, _ in group])
