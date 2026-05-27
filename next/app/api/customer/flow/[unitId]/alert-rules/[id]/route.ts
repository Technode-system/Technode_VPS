import { NextResponse } from "next/server"

import { getCustomerSessionFromCookies } from "@/lib/auth"
import {
  deleteFlowAlertRule,
  listFlowAlertRules,
  updateFlowAlertRule,
} from "@/lib/flow-alerts/store"
import { parseBigIntParam } from "@/lib/alerts/http"
import { parseFlowRulePayload } from "@/lib/flow-alerts/http"

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ unitId: string; id: string }> }
) {
  const session = await getCustomerSessionFromCookies()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { unitId, id } = await params
  const parsedId = parseBigIntParam(id)
  if (!parsedId) {
    return NextResponse.json({ error: "Invalid rule id" }, { status: 400 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
  }

  const parsed = parseFlowRulePayload(body)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  if (parsed.value.unitId !== unitId) {
    return NextResponse.json({ error: "unitId mismatch" }, { status: 400 })
  }

  const rule = await updateFlowAlertRule({
    customerId: session.customerId,
    id: parsedId,
    data: {
      unit_id: parsed.value.unitId,
      type: parsed.value.type,
      severity: parsed.value.severity,
      enabled: parsed.value.enabled,
      meter_scope: parsed.value.meterScope,
      meter_keys: parsed.value.meterKeys,
      field_key: parsed.value.fieldKey,
      direction: parsed.value.direction,
      threshold_value: parsed.value.thresholdValue,
    },
  })

  if (!rule || rule.unitId !== unitId) {
    return NextResponse.json({ error: "Rule not found" }, { status: 404 })
  }

  return NextResponse.json({ rule })
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ unitId: string; id: string }> }
) {
  const session = await getCustomerSessionFromCookies()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { unitId, id } = await params
  const parsedId = parseBigIntParam(id)
  if (!parsedId) {
    return NextResponse.json({ error: "Invalid rule id" }, { status: 400 })
  }

  const rules = await listFlowAlertRules(session.customerId)
  const existing = rules.find((rule) => rule.id === parsedId.toString())
  if (!existing || existing.unitId !== unitId) {
    return NextResponse.json({ error: "Rule not found" }, { status: 404 })
  }

  const removed = await deleteFlowAlertRule(session.customerId, parsedId)
  if (!removed) {
    return NextResponse.json({ error: "Rule not found" }, { status: 404 })
  }

  return NextResponse.json({ ok: true })
}
