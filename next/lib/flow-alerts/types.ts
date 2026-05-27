import type {
  AlertDirection,
  AlertMeterScope,
  AlertRuleType,
  AlertSeverity,
  AlertStatus,
} from "@prisma/client"

export const FLOW_ALERT_RULE_TYPES: AlertRuleType[] = ["metric", "offline"]
export const FLOW_ALERT_SEVERITIES: AlertSeverity[] = ["critical", "warning", "info"]
export const FLOW_ALERT_STATUSES: AlertStatus[] = ["open", "closed"]
export const FLOW_ALERT_METER_SCOPES: AlertMeterScope[] = ["single", "multiple", "all"]
export const FLOW_ALERT_DIRECTIONS: AlertDirection[] = ["above", "below"]

export const FLOW_ALERT_EMAIL_RESEND_COOLDOWN_MS = 60 * 60 * 1000

export function isFlowAlertRuleType(value: string): value is AlertRuleType {
  return FLOW_ALERT_RULE_TYPES.includes(value as AlertRuleType)
}

export function isFlowAlertSeverity(value: string): value is AlertSeverity {
  return FLOW_ALERT_SEVERITIES.includes(value as AlertSeverity)
}

export function isFlowAlertStatus(value: string): value is AlertStatus {
  return FLOW_ALERT_STATUSES.includes(value as AlertStatus)
}

export function isFlowAlertMeterScope(value: string): value is AlertMeterScope {
  return FLOW_ALERT_METER_SCOPES.includes(value as AlertMeterScope)
}

export function isFlowAlertDirection(value: string): value is AlertDirection {
  return FLOW_ALERT_DIRECTIONS.includes(value as AlertDirection)
}

export function formatFlowSeverity(value: AlertSeverity) {
  if (value === "critical") return "Critical"
  if (value === "warning") return "Warning"
  return "Info"
}

export function formatFlowRuleType(value: AlertRuleType) {
  if (value === "metric") return "Metric"
  return "Device Offline"
}
