"""Independent sky geometry test. Run from the source root with Python 3.12."""

from copy import deepcopy
import json
from math import acos, atan2, cos, degrees, dist, hypot, inf, pi, radians, sin, tan, tau
from random import Random
from subprocess import run


SEED = 551207
EPS = radians(1e-7)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def mix(p, u, q, v):
    return tuple(p * x + q * y for x, y in zip(u, v))


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return y*w - z*v, z*u - x*w, x*v - y*u


def unit(v):
    m = hypot(*v)
    return tuple(x/m for x in v)


def vec(pair):
    a, d = map(radians, pair[:2])
    return cos(a)*cos(d), sin(a)*cos(d), sin(d)


def sky(v):
    return [degrees(atan2(v[1], v[0])) % 360, degrees(atan2(v[2], hypot(*v[:2])))]


def separation(a, b):
    return atan2(hypot(*cross(a, b)), dot(a, b))


def east_north(c):
    x = unit(cross((0, 0, 1) if abs(c[2]) < 0.95 else (1, 0, 0), c))
    return x, cross(c, x)


def offset(c, r, t):
    x, y = east_north(c)
    return mix(cos(r), c, sin(r), mix(cos(t), x, sin(t), y))


def projected(q, c):
    return unit(mix(1, q, -dot(q, c), c))


def contacts(first, second):
    """Solve for the contact azimuth about the first cap, in a local frame."""
    c, r = first
    d, s = second
    x, y = east_north(c)
    dx, dy = dot(d, x), dot(d, y)
    for side in ([1, -1] if s else [1]):
        # Dot the inward rim normal with the second centre. Its signed
        # distance from this great-circle plane must be +/- sin(s).
        k = (sin(r)*dot(c, d) - side*sin(s)) / (cos(r)*hypot(dx, dy))
        if abs(k) > 1:
            continue
        for sign in [1, -1]:
            t = atan2(dy, dx) + sign*acos(k)
            u = mix(cos(t), x, sin(t), y)
            a = mix(cos(r), c, sin(r), u)
            n = mix(sin(r), c, -cos(r), u)
            yield a, projected(d, n) if s else d


def clearances(a, b, masks, rim=None):
    """Closest points are endpoints or the radial projection on the swept arc."""
    if rim is None:
        axis = unit(cross(a, b))
        r, span = pi/2, separation(a, b)
    else:
        axis, r, span = rim
    start = projected(a, axis)
    left = cross(axis, start)
    result = []
    for c, radius in masks:
        v = min(separation(a, c), separation(b, c))
        direction = atan2(dot(left, c), dot(start, c))
        if (direction if span >= 0 else -direction) % tau <= abs(span):
            v = min(v, abs(separation(c, axis)-r))
        result.append(v - radius)
    return result


def transition(mask, a, b, masks):
    """Test both oriented rim arcs directly, without a sorted boundary graph."""
    c, r = mask
    u, v = projected(a, c), projected(b, c)
    ang = atan2(dot(c, cross(u, v)), dot(u, v)) % tau
    for span in sorted([ang, ang - tau], key=abs):
        if min(clearances(a, b, masks, (c, r, span))) >= -1e-11:
            return abs(span)*sin(r)
    return inf


def reference(start, end, masks):
    if min(clearances(start, end, masks), default=inf) >= -1e-11:
        return separation(start, end)

    # Each state represents a directed clear great-circle segment, arriving
    # at one contact point. A transition may traverse a whole clear rim arc.
    segments = []
    for i, mask in enumerate(masks):
        for j, other in enumerate(masks[:i] + [(start, 0), (end, 0)]):
            for a, b in contacts(mask, other):
                if min(clearances(a, b, masks)) < -1e-11:
                    continue
                if j < i:
                    segments += [(i, a, j, b), (j, b, i, a)]
                elif j == i:
                    segments.append((-1, start, i, a))
                else:
                    segments.append((i, a, -2, end))

    costs = [separation(a, b) if i == -1 else inf for i, a, j, b in segments]
    links = []
    for k, (_, _, i, a) in enumerate(segments):
        for h, (j, b, _, d) in enumerate(segments):
            if i == j:
                arc = transition(masks[i], a, b, masks)
                if arc < inf:
                    links.append((k, h, arc + separation(b, d)))
    for _ in segments:  # Bellman-Ford with early stopping
        changed = False
        for k, h, w in links:
            if costs[k] + w < costs[h]:
                costs[h] = costs[k] + w
                changed = True
        if not changed:
            break
    return min((x for x, s in zip(costs, segments) if s[2] == -2), default=inf)


def geometry(record):
    masks = [(vec(row), radians(row[2] + record["margin"])) for row in record["caps"]]
    return vec(record["start"]), vec(record["end"]), masks


def audit(record, result, optimum):
    start, end, masks = geometry(record)
    assert result["input"] == record
    direct = result["direct"]
    assert separation(vec(direct["from"]), start) <= EPS
    assert separation(vec(direct["to"]), end) <= EPS
    assert abs(radians(direct["length"]) - separation(start, end)) <= EPS
    for val, reported in zip(clearances(start, end, masks), direct["clearances"], strict=True):
        assert abs(val - radians(reported)) <= EPS
    if optimum == inf:
        assert result["status"] == "disconnected" and result["length"] is None and not result["legs"]
        return
    assert result["status"] == "ok"
    total = 0
    worst = [inf] * len(masks)
    cursor = start
    for part in result["legs"]:
        a, b = vec(part["from"]), vec(part["to"])
        assert separation(cursor, a) <= EPS
        cursor = b
        assert separation(a, b) > 0
        t = radians(part["turn"])
        axis = part["axis"]
        assert abs(hypot(*axis)-1) <= EPS
        if part["kind"] == "great":
            assert part["cap"] is None
            length = separation(a, b)
            assert abs(abs(t)-length) <= EPS and abs(dot(axis, a)) <= EPS
            arrived = mix(cos(t), a, sin(t), cross(axis, a))
            assert dist(b, arrived) <= EPS
            gaps = clearances(a, b, masks)
        else:
            assert part["kind"] == "rim" and 0 <= part["cap"] < len(masks)
            c, r = masks[part["cap"]]
            assert dist(c, axis) <= EPS
            assert abs(t) <= tau and abs(separation(c, a)-r) <= EPS
            u = projected(a, c)
            rim_end = mix(cos(r), c, sin(r), mix(cos(t), u, sin(t), cross(c, u)))
            assert dist(b, rim_end) <= EPS
            length = sin(r) * abs(t)
            gaps = clearances(a, b, masks, (c, r, t))
        assert abs(radians(part["length"]) - length) <= EPS
        total += length
        for i, (val, reported) in enumerate(zip(gaps, part["clearances"], strict=True)):
            assert val >= -EPS and abs(val - radians(reported)) <= EPS
            worst[i] = min(worst[i], val)
    assert separation(cursor, end) <= EPS
    for val, reported in zip(worst, result["clearances"], strict=True):
        assert abs(val - radians(reported)) <= EPS
    assert abs(total - radians(result["length"])) <= EPS
    assert total >= separation(start, end) - EPS and abs(total - optimum) <= EPS


def trials():
    rng = Random(SEED)
    for _ in range(64):
        center = [rng.uniform(0, 360), rng.uniform(-89, 89)]
        c = vec(center)
        t = rng.uniform(0, tau)
        r = radians(rng.uniform(1, 68))
        p, q = [rng.uniform(r + 0.003, radians(88)) for _ in range(2)]
        # Endpoints on opposite meridians through the cap's centre. Either
        # side is optimal by reflection. Use two right spherical triangles.
        length = pi * sin(r)
        for d in [p, q]:
            length += acos(cos(d)/cos(r)) - sin(r)*acos(tan(r)/tan(d))
        yield dict(center=center, start=sky(offset(c, p, t)), end=sky(offset(c, q, t + pi)),
                   margin=0, caps=[[*center, degrees(r)]]), length

    for count in [2, 3]:
        for _ in range(100):
            center = [rng.uniform(0, 360), rng.uniform(-89, 89)]
            c = vec(center)
            t = rng.uniform(0, tau)
            m = rng.uniform(0, 3)
            start = sky(offset(c, radians(66), t))
            end = sky(offset(c, radians(55), t + pi))
            caps = []
            for i in range(count):
                x = radians((i-(count-1)/2)*26 + rng.uniform(-6, 6))
                y = radians(rng.uniform(-19, 19))
                location = sky(offset(c, hypot(x, y), t + atan2(y, x)))
                caps.append([*location, rng.uniform(5, 19)])
            yield dict(center=center, start=start, end=end, margin=m, caps=caps), None

    # Uniform solid angle in a central patch. Test overlapping masks
    # and endpoints close to the chart horizon.
    for _ in range(72):
        center = [rng.uniform(0, 360), rng.uniform(-90, 90)]
        c = vec(center)
        t = rng.uniform(0, tau)
        start = sky(offset(c, radians(rng.uniform(74, 89)), t))
        end = sky(offset(c, radians(rng.uniform(74, 89)), t+pi+rng.uniform(-1.6, 1.6)))
        caps = []
        for i in range(3):
            location = sky(offset(c, acos(rng.uniform(cos(radians(38)), 1)), rng.uniform(0, tau)))
            caps.append([*location, rng.uniform(0.1, 34)])
        yield dict(center=center, start=start, end=end, margin=0.5, caps=caps), None

    for r in (0.1, 1, 10, 45):
        for delta in (-1e-5, 0, 1e-5):
            yield dict(center=[0, 10], start=[311, 0], end=[48, 0],
                       margin=0, caps=[[1, r + delta, r]]), None

    center = [90, 30]
    for r in [8, 9.5]:
        caps = [[*sky(offset(vec(center), radians(10), t*tau/3)), r] for t in range(3)]
        yield dict(center=center, start=center, end=[90, 70], margin=0, caps=caps), None


def negative(record, result, best):
    def bad(change):
        broken = deepcopy(result)
        change(broken)
        try:
            audit(record, broken, best)
        except AssertionError:
            return
        raise AssertionError("Damage undetected")

    bad(lambda r: r.update(length=r["length"]+0.01))
    bad(lambda r: r["legs"][0].update(to=record["start"]))
    bad(lambda r: next(p for p in r["legs"] if p["kind"] == "rim").update(turn=0))
    bad(lambda r: r["legs"][0].update(clearances=[1]))
    # Replace the whole route with the shorter direct segment and its true
    # length and gaps. This report is internally consistent but obstructed.
    bad(lambda r: r.update(legs=[r["direct"]], length=r["direct"]["length"],
                           clearances=r["direct"]["clearances"]))
    bad(lambda r: r["legs"][0].update(axis=[0, 0, 0]))
    return 6


def main():
    if not __debug__:
        raise RuntimeError("Assertions must be enabled")
    data, best = [], []
    closed_form = overlapping = 0
    for item, known in trials():
        start, end, masks = geometry(item)
        score = reference(start, end, masks)
        if known is not None:
            assert abs(score - known) < EPS
            closed_form += 1
        if any(separation(c, d) < r+s for i, (c, r) in enumerate(masks) for d, s in masks[:i]):
            overlapping += 1
        data.extend([item, dict(item, start=item["end"], end=item["start"], caps=item["caps"][::-1])])
        best.extend([score]*2)
    assert best[-1] == inf and best[-3] < inf
    raw = run(["node", "cli.mjs", "--batch"], input=json.dumps(data), text=True,
              stdout=-1, check=True, timeout=45)
    results = json.loads(raw.stdout)
    worst = 0
    legs = obstructed = 0
    for i, (item, result, optimum) in enumerate(zip(data, results, best, strict=True)):
        try:
            audit(item, result, optimum)
        except AssertionError:
            print("Failed case", i, json.dumps(item), "expected", degrees(optimum), "got", result["length"])
            raise
        if optimum < inf:
            worst = max(worst, abs(degrees(optimum) - result["length"]))
        legs += len(result["legs"])
        obstructed += min(result["direct"]["clearances"]) < -1e-7
    faults = negative(data[0], results[0], best[0])
    print(json.dumps(dict(seed=SEED, panels=len(data)//2, withReversals=len(data), overlapping=overlapping,
                          closedForm=closed_form, directBlockedWithReversals=obstructed, legs=legs,
                          maxErrorDegrees=worst, corruptionsRejected=faults)))


if __name__ == "__main__":
    main()
