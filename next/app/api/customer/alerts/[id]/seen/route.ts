import { NextResponse } from "next/server"

import { parseScopedAlertId } from "@/lib/alerts/aggregation"
import { getCustomerSessionFromCookies } from "@/lib/auth"
import { markAlertSeen } from "@/lib/alerts/store"
import { markFlowAlertSeen } from "@/lib/flow-alerts/store"

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getCustomerSessionFromCookies()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params
  const parsed = parseScopedAlertId(id)
  if (!parsed) {
    return NextResponse.json({ error: "Invalid alert id" }, { status: 400 })
  }

  const alert =
    parsed.scope === "flow"
      ? await markFlowAlertSeen(session.customerId, parsed.id)
      : await markAlertSeen(session.customerId, parsed.id)
  if (!alert) {
    return NextResponse.json({ error: "Alert not found" }, { status: 404 })
  }

  return NextResponse.json({
    alert: {
      ...alert,
      id: `${parsed.scope}:${alert.id}`,
      source: parsed.scope,
    },
  })
}
