import json
from pathlib import Path
import subprocess
import sys
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "rank_highlights.py"
DIMENSIONS = ("hook", "coherence", "emotion", "value", "payoff")


def candidate(start, end, ratings):
    return {"start": start, "end": end, "ratings": dict(zip(DIMENSIONS, ratings))}


class RankHighlightsTest(unittest.TestCase):
    def rank(self, candidates, *options):
        return subprocess.run(
            [sys.executable, SCRIPT, *options], input=json.dumps(candidates),
            capture_output=True, text=True,
        )

    def test_weights_default_threshold_and_overlap(self):
        weighted = candidate(10, 20, [100, 80, 75, 60, 50])
        adjacent = candidate(20, 25, [60] * 5)
        overlap = candidate(15, 22, [75] * 5)
        weak = candidate(0, 5, [59] * 5)
        result = self.rank([weak, overlap, adjacent, weighted])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout), [
            {**weighted, "score": 79}, {**adjacent, "score": 60},
        ])

    def test_default_count_and_requested_override(self):
        candidates = [candidate(start, start + 5, [70] * 5) for start in range(0, 20, 5)]
        self.assertEqual(len(json.loads(self.rank(candidates).stdout)), 3)
        self.assertEqual(len(json.loads(self.rank(candidates, "--count", "4").stdout)), 4)

    def test_invalid_ratings_fail(self):
        result = self.rank([candidate(0, 10, [101, 70, 70, 70, 70])])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("ratings must be numbers", result.stderr)
