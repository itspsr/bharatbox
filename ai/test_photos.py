import unittest
from photos import group


class MatchTests(unittest.TestCase):
    def test_similarity_and_duplicate(self):
        groups = []
        for v, name in [([1, 0], 'a'), ([5, 0], 'a'), ([3, 1], 'b'), ([0, 1], 'c'), ([0, 0], 'd')]:
            group(groups, v, name)
        self.assertEqual([members for _, members in groups], [{'a', 'b'}, {'c'}])
