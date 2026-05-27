import { NextResponse } from "next/server"

import { isAlertRuleType, isAlertSeverity, isAlertStatus } from "@/lib/alerts/types"
import {
  mergePagedCombinedRows,
  mergeRecentCombinedRows,
} from "@/lib/alerts/aggregation"
import { getCustomerSessionFromCookies } from "@/lib/auth"
import { listAlertInstances, listRecentOpenUnseenAlerts } from "@/lib/alerts/store"
import {
  listFlowAlertInstances,
  listRecentOpenUnseenFlowAlerts,
} from "@/lib/flow-alerts/store"

export async function GET(request: Request) {
  const session = await getCustomerSessionFromCookies()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const url = new URL(request.url)
  const statusRaw = (url.searchParams.get("status") ?? "").trim().toLowerCase()
  const severityRaw = (url.searchParams.get("severity") ?? "").trim().toLowerCase()
  const typeRaw = (url.searchParams.get("type") ?? "").trim().toLowerCase()
  const seenRaw = (url.searchParams.get("seen") ?? "").trim().toLowerCase()
  const unitId = (url.searchParams.get("unitId") ?? "").trim() || undefined
  const meterKey = (url.searchParams.get("meterKey") ?? "").trim() || undefined
  const page = Number.parseInt(url.searchParams.get("page") ?? "1", 10)
  const limit = Number.parseInt(url.searchParams.get("limit") ?? "20", 10)
  const mode = (url.searchParams.get("mode") ?? "").trim().toLowerCase()

  if (mode === "recent") {
    const [emsRows, flowRows] = await Promise.all([
      listRecentOpenUnseenAlerts(session.customerId, limit),
      listRecentOpenUnseenFlowAlerts(session.customerId, limit),
    ])
    const rows = mergeRecentCombinedRows({ emsRows, flowRows, limit })
    return NextResponse.json({ rows })
  }

  const status = isAlertStatus(statusRaw) ? statusRaw : undefined
  const severity = isAlertSeverity(severityRaw) ? severityRaw : undefined
  const type = isAlertRuleType(typeRaw) ? typeRaw : undefined
  const seen = seenRaw === "true" || seenRaw === "false" ? seenRaw : undefined

  const safePage = Number.isFinite(page) ? Math.max(page, 1) : 1
  const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 100) : 20
  const expandedLimit = Math.max(safePage * safeLimit, 100)
  const [emsResult, flowResult] = await Promise.all([
    listAlertInstances(session.customerId, {
      status,
      severity,
      type,
      seen,
      unitId,
      meterKey,
      page: 1,
      limit: expandedLimit,
    }),
    listFlowAlertInstances(session.customerId, {
      status,
      severity,
      type,
      seen,
      unitId,
      meterKey,
      page: 1,
      limit: expandedLimit,
    }),
  ])

  const combined = mergePagedCombinedRows({
    emsRows: emsResult.rows,
    flowRows: flowResult.rows,
  })

  const start = (safePage - 1) * safeLimit
  const rows = combined.slice(start, start + safeLimit)

  return NextResponse.json({
    page: safePage,
    limit: safeLimit,
    total: combined.length,
    rows,
  })
}
