import type {
  AlertDirection,
  AlertMeterScope,
  AlertRuleType,
  AlertSeverity,
} from "@prisma/client"

import {
  isFlowAlertDirection,
  isFlowAlertMeterScope,
  isFlowAlertRuleType,
  isFlowAlertSeverity,
} from "@/lib/flow-alerts/types"

const ALLOWED_FLOW_FIELDS = new Map<string, "Flow Rate" | "Totalize">([
  ["flow rate", "Flow Rate"],
  ["totalize", "Totalize"],
])

export type FlowRulePayload = {
  unitId: string
  type: AlertRuleType
  severity: AlertSeverity
  enabled: boolean
  meterScope: AlertMeterScope
  meterKeys: string[]
  fieldKey: "Flow Rate" | "Totalize" | null
  direction: AlertDirection | null
  thresholdValue: number | null
}

export function parseFlowRulePayload(input: unknown):
  | { ok: true; value: FlowRulePayload }
  | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Invalid request body" }
  }

  const body = input as Record<string, unknown>
  const unitId = typeof body.unitId === "string" ? body.unitId.trim() : ""
  const typeRaw = typeof body.type === "string" ? body.type.trim().toLowerCase() : ""
  const severityRaw =
    typeof body.severity === "string" ? body.severity.trim().toLowerCase() : ""
  const meterScopeRaw =
    typeof body.meterScope === "string"
      ? body.meterScope.trim().toLowerCase()
      : ""
  const meterKeys = Array.isArray(body.meterKeys)
    ? body.meterKeys
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter((item) => Boolean(item))
    : []

  const fieldKeyRaw =
    typeof body.fieldKey === "string" && body.fieldKey.trim()
      ? body.fieldKey.trim().toLowerCase()
      : null

  const directionRaw =
    typeof body.direction === "string" ? body.direction.trim().toLowerCase() : ""
  const thresholdRaw =
    typeof body.thresholdValue === "number"
      ? body.thresholdValue
      : typeof body.thresholdValue === "string"
        ? Number.parseFloat(body.thresholdValue)
        : Number.NaN

  if (!unitId) {
    return { ok: false, error: "unitId is required" }
  }

  if (!isFlowAlertRuleType(typeRaw)) {
    return { ok: false, error: "type must be metric or offline" }
  }

  if (!isFlowAlertSeverity(severityRaw)) {
    return { ok: false, error: "severity must be critical, warning or info" }
  }

  if (!isFlowAlertMeterScope(meterScopeRaw)) {
    return { ok: false, error: "meterScope must be single, multiple or all" }
  }

  if ((meterScopeRaw === "single" || meterScopeRaw === "multiple") && meterKeys.length === 0) {
    return { ok: false, error: "meterKeys is required for single/multiple scope" }
  }

  if (meterScopeRaw === "single" && meterKeys.length !== 1) {
    return { ok: false, error: "single scope requires exactly one meter key" }
  }

  const fieldKey = fieldKeyRaw ? ALLOWED_FLOW_FIELDS.get(fieldKeyRaw) ?? null : null

  if (typeRaw === "metric") {
    if (!fieldKey) {
      return { ok: false, error: "fieldKey must be Flow Rate or Totalize for metric alerts" }
    }

    if (!isFlowAlertDirection(directionRaw)) {
      return { ok: false, error: "direction must be above or below for metric alerts" }
    }

    if (!Number.isFinite(thresholdRaw)) {
      return { ok: false, error: "thresholdValue must be a valid number for metric alerts" }
    }
  }

  return {
    ok: true,
    value: {
      unitId,
      type: typeRaw,
      severity: severityRaw,
      enabled: typeof body.enabled === "boolean" ? body.enabled : true,
      meterScope: meterScopeRaw,
      meterKeys,
      fieldKey: typeRaw === "metric" ? fieldKey : null,
      direction: typeRaw === "metric" ? (directionRaw as AlertDirection) : null,
      thresholdValue: typeRaw === "metric" ? thresholdRaw : null,
    },
  }
}
