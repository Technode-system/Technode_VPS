const CUSTOMER_FLOW_UNIT_ALIAS = "86236007406718989"
const CUSTOMER_FLOW_UNIT_CANONICAL_ID = "862360074067189"

export function getCustomerFlowChartsHref(unitId = CUSTOMER_FLOW_UNIT_ALIAS) {
  return `/devices/flow/${encodeURIComponent(unitId)}/charts`
}

export function getCustomerFlowMeterHref(unitId: string, meterKey: string) {
  return `/devices/flow/${encodeURIComponent(unitId)}/meters/${encodeURIComponent(meterKey)}`
}

export const CUSTOMER_DEVICE_LANDING_HREF = getCustomerFlowChartsHref()

export function getCustomerDeviceLandingHref(input: {
  unitId: string
  deviceType: string | null
}) {
  if (input.deviceType?.toLowerCase() === "flow-meter") {
    return getCustomerFlowChartsHref(input.unitId)
  }

  return `/devices/ems/${encodeURIComponent(input.unitId)}`
}

export function getCustomerFlowLandingHref() {
  return CUSTOMER_DEVICE_LANDING_HREF
}

export function resolveCustomerFlowUnitId(unitId: string) {
  if (unitId === CUSTOMER_FLOW_UNIT_ALIAS) {
    return CUSTOMER_FLOW_UNIT_CANONICAL_ID
  }

  return unitId
}
