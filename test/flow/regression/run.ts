import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import {
  buildFlowConsumptionBuckets,
  buildFlowConsumptionSeries,
  getFlowMetricValue,
  normalizeIncomingFlowMeters,
  parseFlowMetricNumber,
  readStoredFlowMeters,
} from "../../../next/lib/flow/metrics.ts";

type Metrics = Record<string, unknown>;
type Case = { input: unknown; expected: Record<string, Metrics> };
type Row = { timestamp: string; payload: unknown };
type Fixture = {
  schemaVersion: number;
  family: "normalization" | "series" | "hourly" | "weekly" | "monthly";
  profile: string;
  purpose: string;
  cases?: Case[];
  rows?: Row[];
  options?: { meterKey?: string; range?: "24h" | "7d" | "30d"; now?: string };
  expected?: unknown;
};

// The production bucket functions use the process timezone. Keep the offline
// contract explicit and independent of the developer's workstation settings.
process.env.TZ = "UTC";
const fixtureDirectory = fileURLToPath(new URL("./fixtures/", import.meta.url));
const fixtureNames = readdirSync(fixtureDirectory)
  .filter((name) => name.endsWith(".json"))
  .sort();
assert.ok(fixtureNames.length > 0, "No regression fixtures found");

for (const name of fixtureNames) {
  const fixture = JSON.parse(
    readFileSync(`${fixtureDirectory}/${name}`, "utf8"),
  ) as Fixture;
  test(`${fixture.profile}: ${fixture.family}`, () => {
    assert.equal(fixture.schemaVersion, 1);
    assert.ok(fixture.purpose.length > 0);
    if (fixture.family === "normalization") {
      assert.ok(fixture.cases && fixture.cases.length > 0);
      for (const [index, example] of fixture.cases.entries()) {
        const before = structuredClone(example.input);
        assert.deepEqual(
          normalizeIncomingFlowMeters(example.input),
          example.expected,
          `${name} case ${index}: incoming`,
        );
        assert.deepEqual(
          readStoredFlowMeters(example.input),
          example.expected,
          `${name} case ${index}: stored`,
        );
        assert.deepEqual(
          example.input,
          before,
          `${name} case ${index}: input was mutated`,
        );
      }
      return;
    }

    assert.ok(fixture.rows && fixture.rows.length > 0);
    const before = structuredClone(fixture.rows);
    const { meterKey, range, now } = fixture.options ?? {};
    if (fixture.family === "series") {
      assert.deepEqual(
        buildFlowConsumptionSeries(fixture.rows, { meterKey }),
        fixture.expected,
      );
      // Callers can provide Date instances as well as ISO strings.
      const dateRows = fixture.rows.map((row) => ({
        ...row,
        timestamp: new Date(row.timestamp),
      }));
      assert.deepEqual(
        buildFlowConsumptionSeries(dateRows, { meterKey }),
        fixture.expected,
      );
    } else {
      assert.ok(
        range && now,
        "Bucket fixtures require a range and reference time",
      );
      assert.deepEqual(
        buildFlowConsumptionBuckets(fixture.rows, {
          meterKey,
          range,
          now: new Date(now),
        }),
        fixture.expected,
      );
    }
    assert.deepEqual(
      fixture.rows,
      before,
      "Analytics mutated the caller's observations",
    );
  });
}

test("numeric values reject unsupported and nonfinite inputs", () => {
  for (const input of [
    null,
    undefined,
    {},
    [],
    true,
    false,
    "",
    "bad",
    NaN,
    Infinity,
    -Infinity,
  ]) {
    assert.equal(parseFlowMetricNumber(input), null);
  }
  for (const [input, expected] of [
    [0, 0],
    [-1, -1],
    [0.125, 0.125],
    [" 12.5 ", 12.5],
  ] as const) {
    assert.equal(parseFlowMetricNumber(input), expected);
  }
});

test("metric lookup handles case and whitespace without changing the payload", () => {
  const metrics = { " flow RATE ": "2.5", TOTALIZE: 0 };
  assert.equal(getFlowMetricValue(metrics, "Flow Rate"), 2.5);
  assert.equal(getFlowMetricValue(metrics, "Totalize"), 0);
  assert.equal(getFlowMetricValue(metrics, "absent"), null);
  assert.deepEqual(metrics, { " flow RATE ": "2.5", TOTALIZE: 0 });
});

test("empty series and absent meters have explicit empty results", () => {
  assert.deepEqual(buildFlowConsumptionSeries([], {}), {
    totalizeDelta: 0,
    averageFlowRate: null,
    points: [],
  });
  for (const range of ["24h", "7d", "30d"] as const) {
    const result = buildFlowConsumptionBuckets([], {
      range,
      now: new Date("2026-06-15T12:00:00Z"),
    });
    assert.equal(result.length, range === "24h" ? 24 : range === "7d" ? 7 : 30);
    assert.ok(result.every((bucket) => bucket.consumption === 0));
  }
});
