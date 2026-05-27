import { NextResponse } from "next/server"

import { getCustomerSessionFromCookies } from "@/lib/auth"
import { markAllAlertsSeen } from "@/lib/alerts/store"
import { markAllFlowAlertsSeen } from "@/lib/flow-alerts/store"

export async function POST() {
  const session = await getCustomerSessionFromCookies()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const [emsUpdated, flowUpdated] = await Promise.all([
    markAllAlertsSeen(session.customerId),
    markAllFlowAlertsSeen(session.customerId),
  ])
  const updated = emsUpdated + flowUpdated
  return NextResponse.json({ updated })
}
