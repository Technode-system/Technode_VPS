import assert from "node:assert/strict"
import test from "node:test"

import { parseDataPayload } from "@/lib/ems/service"
import {
  isLikelyFlowDataPayload,
  parseFlowConnectionPayload,
  parseFlowDataPayload,
  parseFlowIncomingPayload,
  parseFlowTopicMessageType,
  parseFlowTopicUnitId,
} from "@/lib/flow/service"

const flowPayload = {
  ID: "862360074067189",
  Status: "Online",
  Signal: 83,
  Location: "PUMP STATION",
  data: {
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
  },
  TS: "1778332093",
  DT: "2026-03-31 12:33:21",
}

test("flow topic parsing supports shared topic shape", () => {
  assert.equal(parseFlowTopicUnitId("862360074067189/connection"), "862360074067189")
  assert.equal(parseFlowTopicMessageType("/862360074067189/data"), "data")
})

test("parseFlowIncomingPayload returns object", () => {
  const payload = parseFlowIncomingPayload('{"ID":"862360074067189","Status":"Online"}')
  assert.equal(typeof payload, "object")
})

test("parseFlowConnectionPayload accepts numeric ID and online/offline status", () => {
  const online = parseFlowConnectionPayload({
    ID: "862360074067189",
    Status: "Online",
    Location: "PUMP STATION",
    TS: "1778332093",
  })
  assert.equal(online.id, "862360074067189")
  assert.equal(online.state, "online")

  const offline = parseFlowConnectionPayload({
    ID: "862360074067189",
    Status: "Offline",
    TS: "1778332093",
  })
  assert.equal(offline.state, "offline")
})

test("parseFlowConnectionPayload rejects non numeric ID", () => {
  assert.throws(
    () =>
      parseFlowConnectionPayload({
        ID: "WM-862360074067189",
        Status: "Online",
      }),
    /numeric/i
  )
})

test("parseFlowDataPayload accepts keyed slave flow shape", () => {
  const payload = parseFlowDataPayload(flowPayload)
  assert.equal(payload.id, "862360074067189")
  assert.deepEqual(Object.keys(payload.meters), ["1", "2"])
  assert.equal(payload.meters["1"]?.["Flow Rate"], 102.56)
  assert.equal(payload.meters["2"]?.Totalize, 12890.45)
})

test("parseFlowDataPayload rejects when both Flow Rate and Totalize are missing", () => {
  assert.throws(
    () =>
      parseFlowDataPayload({
        ID: "862360074067189",
        Status: "Online",
        data: {},
      }),
    /Flow Rate|Totalize/i
  )
})

test("payload auto-detection separates flow payloads from EMS payloads", () => {
  assert.equal(isLikelyFlowDataPayload(flowPayload), true)

  const emsLikePayload = {
    ID: "862360079818097",
    Status: "Online",
    data: {
      "1": {
        name: "MFM-1",
        VRN: 251.5,
      },
    },
  }

  assert.equal(isLikelyFlowDataPayload(emsLikePayload), false)
  assert.doesNotThrow(() => parseDataPayload(emsLikePayload))
})
