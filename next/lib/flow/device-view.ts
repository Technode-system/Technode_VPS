import {
  getCustomerFlowChartsHref,
  getCustomerFlowMeterHref,
} from "@/lib/customer/device-navigation"

type LatestMeter = {
  meterKey: string
  name: string
  label: string | null
}

type FlowUnitSummary = {
  id: string
  unitId: string
  displayName: string | null
  status: string
  locationLabel: string | null
  meterCount: number
  latestMeters: LatestMeter[]
}

export function buildFlowDeviceGroups(units: FlowUnitSummary[]) {
  return units.map((unit) => ({
    id: unit.id,
    unitId: unit.unitId,
    title: unit.displayName?.trim() || unit.unitId,
    status: unit.status,
    locationLabel: unit.locationLabel,
    meterCount: unit.meterCount,
    unitHref: getCustomerFlowChartsHref(unit.unitId),
    devices: unit.latestMeters.map((meter) => ({
      meterKey: meter.meterKey,
      title: meter.label?.trim() || meter.name.trim() || `Slave ${meter.meterKey}`,
      href: getCustomerFlowMeterHref(unit.unitId, meter.meterKey),
    })),
  }))
}
