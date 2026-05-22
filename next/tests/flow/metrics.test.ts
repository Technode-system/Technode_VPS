import assert from "node:assert/strict"
import test from "node:test"

import {
  buildFlowConsumptionSeries,
  getFlowMetricValue,
  normalizeIncomingFlowMeters,
  readStoredFlowMeters,
} from "@/lib/flow/metrics"

test("normalizeIncomingFlowMeters accepts keyed slave payloads", () => {
  const meters = normalizeIncomingFlowMeters({
    "1": {
      name: "FLOW-METER-1",
      "Flow Rate": 102.56,
      Totalize: 13765.78,
    },
    "2": {
      name: "FLOW-METER-2",
      "Flow Rate": 98.21,
      Totalize: 12890.45,
    },
  })

  assert.deepEqual(Object.keys(meters), ["1", "2"])
  assert.equal(meters["1"]?.name, "FLOW-METER-1")
  assert.equal(meters["2"]?.["Flow Rate"], 98.21)
})

test("readStoredFlowMeters supports legacy flat and keyed payloads", () => {
  assert.deepEqual(
    Object.keys(
      readStoredFlowMeters({
        flow: { name: "Flow Meter", "Flow Rate": 12, Totalize: 50 },
      })
    ),
    ["flow"]
  )

  assert.deepEqual(
    Object.keys(
      readStoredFlowMeters({
        "1": { name: "FLOW-METER-1", "Flow Rate": 12, Totalize: 50 },
        "2": { name: "FLOW-METER-2", "Flow Rate": 15, Totalize: 70 },
      })
    ),
    ["1", "2"]
  )

  const legacyFlat = readStoredFlowMeters({
    name: "Flow Meter",
    "Flow Rate": 33.2,
    Totalize: 45.8,
  })
  assert.deepEqual(Object.keys(legacyFlat), ["flow"])
  assert.equal(legacyFlat.flow?.["Flow Rate"], 33.2)
})

test("getFlowMetricValue resolves exact and case-insensitive metric names", () => {
  assert.equal(
    getFlowMetricValue({ "Flow Rate": 102.56, Totalize: 99 }, "Flow Rate"),
    102.56
  )
  assert.equal(
    getFlowMetricValue({ "flow rate": 88.2 }, "Flow Rate"),
    88.2
  )
})

test("buildFlowConsumptionSeries scopes totals to the selected meter key", () => {
  const summary = buildFlowConsumptionSeries(
    [
      {
        timestamp: new Date("2026-03-31T00:00:00Z"),
        payload: {
          "1": { name: "FLOW-METER-1", "Flow Rate": 101, Totalize: 100 },
          "2": { name: "FLOW-METER-2", "Flow Rate": 98, Totalize: 200 },
        },
      },
      {
        timestamp: new Date("2026-03-31T01:00:00Z"),
        payload: {
          "1": { name: "FLOW-METER-1", "Flow Rate": 104, Totalize: 112 },
          "2": { name: "FLOW-METER-2", "Flow Rate": 99, Totalize: 245 },
        },
      },
    ],
    { meterKey: "2" }
  )

  assert.equal(summary.totalizeDelta, 45)
  assert.equal(summary.averageFlowRate, 98.5)
  assert.equal(summary.points.length, 2)
})
