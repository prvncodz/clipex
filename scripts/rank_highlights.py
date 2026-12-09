#!/usr/bin/env python3
"""Rank speech-led highlight candidates by their editorial ratings.

Read a JSON array from stdin and write selected candidates to stdout.
Candidates have start and end in source seconds, plus a ratings object
with hook, coherence, emotion, value, and payoff scores from 0 to 100.
Other fields are preserved.
"""

import argparse
import json
import math
import sys


WEIGHTS = {"hook": 30, "coherence": 25, "emotion": 20, "value": 15, "payoff": 10}


def rank(candidates, count, minimum_score):
    ranked = []
    for candidate in candidates:
        start, end = candidate["start"], candidate["end"]
        if not (math.isfinite(start) and math.isfinite(end) and 0 <= start < end):
            raise ValueError("candidate needs a finite, increasing interval")
        ratings = candidate["ratings"]
        if ratings.keys() != WEIGHTS.keys():
            raise ValueError("ratings must contain hook, coherence, emotion, value, and payoff")
        if any(type(value) not in (int, float) or not 0 <= value <= 100
               for value in ratings.values()):
            raise ValueError("ratings must be numbers from 0 to 100")
        score = sum(ratings[key] * weight for key, weight in WEIGHTS.items()) / 100
        if score >= minimum_score:
            ranked.append({**candidate, "score": score})

    selected = []
    for candidate in sorted(ranked, key=lambda item: (-item["score"], item["start"])):
        if all(candidate["end"] <= other["start"] or candidate["start"] >= other["end"]
               for other in selected):
            selected.append(candidate)
            if len(selected) == count:
                break
    return selected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--count", type=int, default=3)
    parser.add_argument("--minimum-score", type=float, default=60)
    args = parser.parse_args()
    if args.count < 1 or not 0 <= args.minimum_score <= 100:
        parser.error("count must be positive and minimum score must be from 0 to 100")
    try:
        selected = rank(json.load(sys.stdin), args.count, args.minimum_score)
    except (KeyError, TypeError, ValueError) as error:
        parser.error(str(error))
    json.dump(selected, sys.stdout, indent=2)
    print()


if __name__ == "__main__":
    main()
