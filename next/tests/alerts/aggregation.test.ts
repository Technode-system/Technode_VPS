import assert from "node:assert/strict"
import test from "node:test"

import {
  mergePagedCombinedRows,
  mergeRecentCombinedRows,
  parseScopedAlertId,
  toCombinedAlertId,
} from "@/lib/alerts/aggregation"

test("toCombinedAlertId prefixes source", () => {
  assert.equal(toCombinedAlertId("ems", "10"), "ems:10")
  assert.equal(toCombinedAlertId("flow", "11"), "flow:11")
})

test("mergeRecentCombinedRows merges, sorts by triggered time desc, and limits", () => {
  const rows = mergeRecentCombinedRows({
    emsRows: [
      { id: "1", title: "EMS", triggeredAt: "2026-05-27T09:00:00.000Z" },
    ],
    flowRows: [
      { id: "2", title: "FLOW", triggeredAt: "2026-05-27T10:00:00.000Z" },
    ],
    limit: 1,
  })

  assert.equal(rows.length, 1)
  assert.equal(rows[0]?.id, "flow:2")
  assert.equal(rows[0]?.source, "flow")
})

test("mergePagedCombinedRows sorts by status and then triggered time desc", () => {
  const rows = mergePagedCombinedRows({
    emsRows: [
      {
        id: "1",
        status: "active",
        title: "EMS older",
        triggeredAt: "2026-05-27T08:00:00.000Z",
      },
    ],
    flowRows: [
      {
        id: "2",
        status: "active",
        title: "FLOW newer",
        triggeredAt: "2026-05-27T09:00:00.000Z",
      },
      {
        id: "3",
        status: "cleared",
        title: "FLOW cleared",
        triggeredAt: "2026-05-27T11:00:00.000Z",
      },
    ],
  })

  assert.equal(rows[0]?.status, "active")
  assert.equal(rows[0]?.id, "flow:2")
  assert.equal(rows[1]?.id, "ems:1")
  assert.equal(rows[2]?.status, "cleared")
})

test("parseScopedAlertId accepts scoped and legacy ids", () => {
  const scoped = parseScopedAlertId("flow:42")
  assert.equal(scoped?.scope, "flow")
  assert.equal(scoped?.id, BigInt("42"))

  const legacy = parseScopedAlertId("99")
  assert.equal(legacy?.scope, "ems")
  assert.equal(legacy?.id, BigInt("99"))

  assert.equal(parseScopedAlertId("abc"), null)
  assert.equal(parseScopedAlertId("bad:1"), null)
})
