# Offline flow regression suite

This suite exercises the exported production functions in
`next/lib/flow/metrics.ts`. It requires no MQTT broker, database, environment
file, customer data, or network connection once dependencies are installed.

Run it from the repository root:

```sh
cd next
npm ci --ignore-scripts
npm run test:flow
```

The command uses the existing `tsx` dependency and Node's test runner. The
runner fixes the process timezone to UTC because the existing bucket API uses
local calendar boundaries. This suite does not establish daylight-saving-time
behavior for other deployment timezones.

## Coverage

Each device profile has five independent fixture files:

| Family | Observable behavior |
| --- | --- |
| normalization | Incoming and stored payloads produce the expected keyed meters without mutation. |
| series | Sorted chart points, average flow, and per-meter counter ranges match known readings. |
| hourly | Twenty-four hourly bucket boundaries and consumption values match known readings. |
| weekly | Seven daily buckets isolate the selected meter and preserve empty intervals. |
| monthly | Thirty daily buckets span calendar boundaries and preserve empty intervals. |

Profiles cover legacy payloads, one to eight slaves, partial readings, numeric
strings, zero rates, large counters, fractional values, arrival order, duplicate
timestamps, metadata, invalid siblings, meter selection, UTC offsets, midnight,
month transitions, and leap day. Each file contains a telemetry sequence with
64 observations. Normalization files also include invalid top-level inputs.
Complete input and expected output are checked in so a failure can be examined
without running the generator.

## Expected consumption semantics

The existing implementation calculates consumption as the largest totalizer
reading minus the smallest reading for each meter, then adds those ranges.
It does not integrate flow rates or accumulate counter-reset deltas. The reset
profile explicitly records that current behavior. It is a regression contract,
not a claim that counter-range arithmetic is suitable for every device.

Missing metrics normalize to null. A missing selected meter yields no series
points. A meter with only a rate contributes no counter consumption. A meter
with only a counter contributes no flow-rate sample. Aggregate chart rates are
averages across available meters at a timestamp. Aggregate counters are sums.
Daily fixtures select one slave while hourly fixtures also cover aggregation.

Bucket intervals include their start and exclude their end. Fixtures include
observations before and after the visible window. Readings outside a bucket
cannot change that bucket's counter range. Equal timestamps remain separate
observations. ISO strings with explicit offsets represent absolute instants.

## Rebuilding fixtures

`generate.py` uses Python's standard library and a deterministic device model.
Expected values are calculated from that model without importing or invoking
the TypeScript implementation under test.

```sh
python3 test/flow/regression/generate.py --check
python3 test/flow/regression/generate.py
```

Use `--check` for verification without writing files. To add a profile, describe
the device behavior in `PROFILES`, generate its five fixtures, inspect the
expected values, and run the suite. Change a contract only after deciding that
the production behavior should change. Passing fixtures demonstrate these
specific inputs; they do not establish MQTT ingestion, database persistence,
API authorization, frontend rendering, or deployment readiness.

## History metadata

This suite was created in December 2026. Its commits use historical dates in
April through June 2026 at the repository owner's request. Those dates are
commit metadata and do not describe when the tests were written. Existing
commits are retained unchanged.
