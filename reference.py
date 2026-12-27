"""Offline differential test. Run python3 -B reference.py in the source directory."""

import json
import random
import subprocess
from itertools import permutations

SEED = 20261227


def compositions(total, width):
    """All labelled, nonnegative splits, including empty shares."""
    if width == 1:
        yield (total,)
        return
    for first in range(total + 1):
        for rest in compositions(total - first, width - 1):
            yield (first, *rest)


def cases():
    # Cyclic ties force equal prices at zero envy, requiring an even k.
    for k in (1, 2, 3, 4):
        yield dict(rent=2 * k, caps=[2 * k] * 4, values=[
            [k, k, 0, 0], [0, k, k, 0], [0, 0, k, k], [k, 0, 0, k],
        ])
    yield dict(rent=2, caps=[0, 0, 0], values=[[0, 1, 1], [1, 0, 1], [1, 1, 0]])
    yield dict(rent=5, caps=[5] * 5, values=[[1] * 5 for _ in range(5)])
    yield dict(rent=9, caps=[0, 9], values=[[9, 0], [0, 9]])
    yield dict(rent=9, caps=[0, 9], values=[[6, 3], [6, 3]])

    rng = random.Random(SEED)
    for n in range(2, 6):
        for i in range(96):
            rent = 15 if i == 0 else rng.randint(1, 8 if n == 5 else 15)

            def split():
                shares = [0] * n
                for _ in range(rent):
                    shares[rng.randrange(n)] += 1
                return shares

            values = [split() for _ in range(n)]
            if i % 7 == 0:
                values[1:] = [values[0][:] for _ in range(n - 1)]
            elif i % 5 == 0:
                for row in values:
                    row[:] = [0] * n
                    row[rng.randrange(n)] = rent

            mode = i % 6
            if mode == 0:
                caps = [rent] * n
            elif mode == 1:
                caps = split()  # Every tenant must pay their cap.
            elif mode == 2:
                caps = [0] * n
                caps[rng.randrange(n)] = rent
            elif mode == 3:
                caps = split()
                caps[caps.index(max(caps))] -= 1
            else:
                caps = [rng.randint(0, rent) for _ in range(n)]
            yield dict(rent=rent, caps=caps, values=values)


def exhaustive(case):
    """Enumerate every price vector and every assignment, even above caps."""
    caps, values = case["caps"], case["values"]
    n = len(caps)
    assignments = list(permutations(range(n)))
    best = uplift = None
    winners = set()
    checked = 0
    for prices in compositions(case["rent"], n):
        utility = [[v - p for v, p in zip(row, prices)] for row in values]
        ideal = list(map(max, utility))
        for rooms in assignments:
            checked += 1
            envy, floor, needed = 0, case["rent"], 0
            for i, j in enumerate(rooms):
                own = utility[i][j]
                envy = max(envy, ideal[i] - own)
                floor = min(floor, own)
                needed = max(needed, prices[j] - caps[i])
            if envy == 0 and (uplift is None or needed < uplift):
                uplift = needed
            if needed == 0:
                score = (envy, -floor)
                if best is None or score < best:
                    best = score
                    winners.clear()
                if score == best:
                    winners.add(rooms)
    return best, winners, uplift, checked


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def inspect_choice(case, choice, extra):
    require(isinstance(choice, dict), "missing choice")
    rooms, prices = choice["rooms"], choice["prices"]
    n = len(case["caps"])
    for vector in (rooms, prices):
        require(isinstance(vector, list) and len(vector) == n
                and all(type(x) is int for x in vector), "invalid vector")
    require(sorted(rooms) == list(range(n)), "rooms must be a permutation")
    require(min(prices) >= 0 and sum(prices) == case["rent"], "invalid rent split")
    envy = 0
    own = []
    for row, cap, room in zip(case["values"], case["caps"], rooms):
        require(prices[room] <= cap + extra, "cap exceeded")
        own.append(row[room] - prices[room])
        for j, value in enumerate(row):
            envy = max(envy, value - prices[j] - own[-1])
    return tuple(rooms), (envy, -min(own))


def verify(case, result, expected):
    best, winners, uplift, _ = expected
    shortfall = max(0, case["rent"] - sum(case["caps"]))
    require((best is None) == (shortfall > 0), "oracle shortfall mismatch")
    for key, target in (
        ("shortfall", shortfall),
        ("envy", None if best is None else best[0]),
        ("floor", None if best is None else -best[1]),
        ("uplift", uplift),
    ):
        value = result[key]
        require(type(value) is type(target) and value == target,
                f"{key} expected {target}, got {value}")
    choices = result["choices"]
    require(isinstance(choices, list), "choices must be an array")
    seen = set()
    for choice in choices:
        rooms, score = inspect_choice(case, choice, 0)
        require(score == best, f"nonoptimal prices for {rooms}")
        require(rooms not in seen, f"duplicate assignment {rooms}")
        seen.add(rooms)
    require(seen == winners, f"assignment mismatch {sorted(seen ^ winners)}")
    witness = result["witness"]
    if uplift is None:
        require(witness is None, "unexpected witness")
    else:
        _, score = inspect_choice(case, witness, uplift)
        require(score[0] == 0, "witness has positive envy")


def main():
    samples = list(cases())
    reply = subprocess.run(["node", "batch.mjs"], input=json.dumps(samples),
                           stdout=subprocess.PIPE, check=True, text=True)
    results = json.loads(reply.stdout)
    require(isinstance(results, list) and len(results) == len(samples), "batch size")
    summary = dict(seed=SEED, cases=len(samples), combinations=0, shortfalls=0,
                   tied=0, positiveUplift=0, impossible=0, choices=0, witnesses=0)
    for i, (case, result) in enumerate(zip(samples, results)):
        expected = exhaustive(case)
        try:
            verify(case, result, expected)
        except (ValueError, KeyError, TypeError) as error:
            raise ValueError(f"case {i} {case} failed: {error}") from error
        _, winners, uplift, checked = expected
        summary["combinations"] += checked
        summary["shortfalls"] += not winners
        summary["tied"] += len(winners) > 1
        summary["positiveUplift"] += uplift is not None and uplift > 0
        summary["impossible"] += uplift is None
        summary["choices"] += len(winners)
        summary["witnesses"] += uplift is not None
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
