import assert from "node:assert/strict"
import test from "node:test"

import { buildFlowDeviceGroups } from "@/lib/flow/device-view"

test("buildFlowDeviceGroups renders slave cards under the parent unit", () => {
  const groups = buildFlowDeviceGroups([
    {
      id: "1",
      unitId: "862360074067189",
      displayName: null,
      status: "Online",
      locationLabel: "PUMP STATION",
      meterCount: 2,
      latestMeters: [
        { meterKey: "1", name: "FLOW-METER-1", label: null },
        { meterKey: "2", name: "FLOW-METER-2", label: null },
      ],
    },
  ])

  assert.equal(groups[0]?.devices.length, 2)
  assert.equal(
    groups[0]?.devices[0]?.href,
    "/devices/flow/862360074067189/charts?meter=1"
  )
})
