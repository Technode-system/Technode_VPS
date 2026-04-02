#!/usr/bin/env python3
"""Build deterministic flow contract fixtures without executing production code."""

import argparse
import copy
import datetime as dt
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UTC = dt.timezone.utc
FAMILIES = ("normalization", "series", "hourly", "weekly", "monthly")
PROFILES = (
    ("legacy-numbers", "Direct legacy payloads with numeric readings.", {}),
    ("legacy-strings", "Direct legacy payloads with numeric strings.", {"strings": True}),
    ("single-slave", "One keyed slave, preserving its device key.", {"meters": 1}),
    ("two-slaves", "Two independent counters on the same unit.", {"meters": 2}),
    ("four-slaves", "Four independent counters on the same unit.", {"meters": 4}),
    ("eight-slaves", "Eight independent counters on the same unit.", {"meters": 8}),
    ("idle-meters", "Zero flow and unchanging counters remain valid readings.", {"meters": 2, "idle": True}),
    ("fractional-readings", "Binary-exact fractional rates and counter increments.", {"meters": 2, "fractional": True}),
    ("large-counters", "Large finite counters retain their increments.", {"meters": 2, "large": True}),
    ("totalize-only", "Counters without flow rates produce null averages.", {"meters": 2, "total_only": True}),
    ("rate-only", "Rates without counters produce zero consumption.", {"meters": 2, "rate_only": True}),
    ("mixed-partial", "Different slaves may report different available metrics.", {"meters": 3, "partial": True}),
    ("zero-baseline", "A zero counter is included in consumption calculations.", {"meters": 2, "zero_base": True}),
    ("counter-reset-range", "Current consumption contract uses counter range across a reset.", {"meters": 2, "reset": True}),
    ("reverse-arrival", "Reverse arrival order must not change sorted chart output.", {"meters": 2, "reverse": True}),
    ("sparse-readings", "Missing intervals remain absent rather than interpolated.", {"meters": 2, "sparse": True}),
    ("duplicate-times", "Equal timestamps retain both observations in arrival order.", {"meters": 2, "duplicates": True}),
    ("string-whitespace", "Numeric string whitespace is accepted.", {"meters": 2, "strings": True, "whitespace": True}),
    ("padded-names", "Nonempty display names are trimmed during normalization.", {"meters": 2, "padded": True}),
    ("unnamed-slaves", "Missing names do not remove valid keyed meters.", {"meters": 2, "unnamed": True}),
    ("metadata-siblings", "Unit metadata beside slave objects is not a meter.", {"meters": 2, "metadata": True}),
    ("vendor-fields", "Unknown fields within a valid meter are preserved.", {"meters": 2, "vendor": True}),
    ("invalid-siblings", "Nulls, arrays and nonmetric objects are ignored as slaves.", {"meters": 2, "invalid_siblings": True}),
    ("missing-selection", "Selecting an absent meter yields no points or consumption.", {"meters": 2, "missing_selection": True}),
    ("midnight-window", "Hourly windows may cross a UTC midnight.", {"meters": 2, "now": "2026-06-01T00:15:00+00:00"}),
    ("window-edge", "Samples exactly on the first bucket boundary are included.", {"meters": 2, "edge": True}),
    ("month-boundary", "Daily windows span months without dropping samples.", {"meters": 2, "now": "2026-05-02T08:15:00+00:00"}),
    ("leap-day", "Daily windows include February 29 in leap years.", {"meters": 2, "now": "2024-03-02T08:15:00+00:00"}),
    ("offset-timestamps", "Explicit UTC offsets describe the same sample instants.", {"meters": 2, "offset": True}),
    ("negative-readings", "Finite signed readings follow the existing range contract.", {"meters": 2, "negative": True}),
    ("invalid-metric-values", "An invalid metric is null when its companion is valid.", {"meters": 2, "invalid_metric": True}),
)


def iso(value):
    return value.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def measurement(index, meter, config):
    rate = (index % 7 + 1) * (meter + 1)
    counter = 1000 * (meter + 1) + index * (meter + 2)
    if config.get("zero_base"):
        counter = index * (meter + 2)
    if config.get("idle"):
        rate, counter = 0, 1000 * (meter + 1)
    if config.get("fractional"):
        rate, counter = rate / 8, counter / 8
    if config.get("large"):
        counter += 2**40
    if config.get("reset") and index >= 24:
        counter = (index - 24) * (meter + 2)
    if config.get("negative"):
        rate, counter = -rate, counter - 2000
    if config.get("total_only") or (config.get("partial") and meter == 0):
        rate = None
    if config.get("rate_only") or (config.get("partial") and meter == 1):
        counter = None
    if config.get("invalid_metric"):
        if index % 2:
            rate = None
        else:
            counter = None
    return rate, counter


def sample(index, config):
    """Expected numbers come from the device model, not the production parser."""
    raw, expected = {}, {}
    for meter in range(config.get("meters", 1)):
        rate, counter = measurement(index, meter, config)
        actual = {"Flow Rate": rate, "Totalize": counter}
        if not config.get("unnamed"):
            actual["name"] = f"Meter {meter + 1}"
        if config.get("vendor"):
            actual["firmware"] = "contract-fixture-1"
            actual["diagnostics"] = {"quality": 99, "sequence": index}
        normalized = copy.deepcopy(actual)
        for key in ("Flow Rate", "Totalize"):
            if actual[key] is None:
                if config.get("invalid_metric"):
                    actual[key] = "unavailable" if index % 2 else {"error": "sensor"}
                else:
                    del actual[key]
            elif config.get("strings"):
                actual[key] = str(actual[key])
                if config.get("whitespace"):
                    actual[key] = "  " + actual[key] + "  "
        if config.get("padded"):
            actual["name"] = "  " + actual["name"] + "  "
        key = f"slave-{meter + 1}" if "meters" in config else "flow"
        raw[key], expected[key] = actual, normalized
    if "meters" not in config:
        return raw["flow"], expected
    if config.get("metadata"):
        raw.update({"ID": "UNIT-FIXTURE", "Signal": 81, "Status": "online"})
    if config.get("invalid_siblings"):
        raw.update({"null-slave": None, "array-slave": [], "text-slave": "offline", "metadata": {"signal": 81}})
    return raw, expected


def selected(normalized, meter_key):
    if meter_key is None:
        return normalized
    return {meter_key: normalized[meter_key]} if meter_key in normalized else {}


def consumption(observations):
    values = {}
    for _, meters in observations:
        for key, meter in meters.items():
            counter = meter["Totalize"]
            if counter is not None:
                values.setdefault(key, []).append(counter)
    return sum(max(v) - min(v) for v in values.values())


def make_fixture(profile, description, config, family):
    now = dt.datetime.fromisoformat(config.get("now", "2026-06-15T12:15:00+00:00"))
    count = 64
    meter_key = "missing-meter" if config.get("missing_selection") else None
    if family in ("weekly", "monthly") and "meters" in config and not meter_key:
        meter_key = "slave-1"
    result = {"schemaVersion": 1, "profile": profile, "purpose": description, "family": family}
    if family == "normalization":
        result["cases"] = [dict(zip(("input", "expected"), sample(i, config))) for i in range(count)]
        result["cases"].extend({"input": value, "expected": {}} for value in (None, [], "offline", 42, {}, {"Flow Rate": "bad", "Totalize": None}))
        return result
    span = {"series": 24, "hourly": 24, "weekly": 7, "monthly": 30}[family]
    hourly = family in ("series", "hourly")
    unit = dt.timedelta(hours=1) if hourly else dt.timedelta(days=1)
    start = now.replace(minute=0, second=0, microsecond=0)
    if not hourly:
        start = start.replace(hour=0)
    start -= (span - 1) * unit
    rows, observations = [], []
    # Two readings per bucket, plus before/after-window observations.
    for i in range(count):
        slot = i // 2 - 1
        stamp = start + slot * unit + (unit / 4 if i % 2 else dt.timedelta())
        if config.get("sparse"):
            stamp += (i // 8) * unit
        if config.get("duplicates") and i % 2:
            stamp -= unit / 4
        if config.get("edge"):
            stamp = start + slot * unit + dt.timedelta(milliseconds=(-1, 0, 1)[i % 3])
        payload, normalized = sample(i, config)
        encoded_stamp = iso(stamp)
        if config.get("offset"):
            encoded_stamp = stamp.astimezone(dt.timezone(dt.timedelta(hours=5, minutes=30))).isoformat(timespec="milliseconds")
        rows.append({"timestamp": encoded_stamp, "payload": payload})
        observations.append((stamp, selected(normalized, meter_key)))
    if config.get("reverse"):
        rows.reverse()
        observations.reverse()
    result["rows"] = rows
    result["options"] = {"meterKey": meter_key} if meter_key else {}
    if family == "series":
        points = []
        for stamp, meters in sorted(observations, key=lambda obs: obs[0]):
            if not meters:
                continue
            rates = [m["Flow Rate"] for m in meters.values() if m["Flow Rate"] is not None]
            counters = [m["Totalize"] for m in meters.values() if m["Totalize"] is not None]
            points.append({"timestamp": iso(stamp), "flowRate": sum(rates) / len(rates) if rates else None, "totalize": sum(counters) if counters else None})
        rates = [p["flowRate"] for p in points if p["flowRate"] is not None]
        result["expected"] = {"totalizeDelta": consumption(observations), "averageFlowRate": sum(rates) / len(rates) if rates else None, "points": points}
    else:
        result["options"].update({"range": {"hourly": "24h", "weekly": "7d", "monthly": "30d"}[family], "now": iso(now)})
        result["expected"] = [
            {"date": iso(start + bucket * unit), "consumption": consumption([(stamp, meters) for stamp, meters in observations if start + bucket * unit <= stamp < start + (bucket + 1) * unit])}
            for bucket in range(span)
        ]
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare fixtures without overwriting them")
    args = parser.parse_args()
    destination = ROOT / "fixtures"
    destination.mkdir(exist_ok=True)
    failures = []
    for profile, description, config in PROFILES:
        for family in FAMILIES:
            path = destination / f"{profile}.{family}.json"
            content = json.dumps(make_fixture(profile, description, config, family), indent=2, ensure_ascii=False, allow_nan=False) + "\n"
            if args.check:
                if not path.exists() or path.read_text() != content:
                    failures.append(path.name)
            else:
                path.write_text(content)
    expected_names = {f"{profile}.{family}.json" for profile, _, _ in PROFILES for family in FAMILIES}
    failures.extend(p.name for p in destination.glob("*.json") if p.name not in expected_names)
    if failures:
        raise SystemExit("Fixture differences: " + ", ".join(failures))
    print(f"{'Verified' if args.check else 'Generated'} {len(PROFILES) * len(FAMILIES)} deterministic fixtures")


if __name__ == "__main__":
    main()
