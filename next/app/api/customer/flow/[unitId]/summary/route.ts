import { NextResponse } from "next/server"

import { getCustomerSessionFromCookies } from "@/lib/auth"
import { getCustomerFlowSummary } from "@/lib/flow/queries"

type SummaryRange = "24h" | "7d" | "30d"

function parseRange(raw: string | null): SummaryRange {
  if (raw === "24h" || raw === "7d" || raw === "30d") {
    return raw
  }

  return "7d"
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ unitId: string }> }
) {
  const session = await getCustomerSessionFromCookies()

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { unitId } = await params
  const url = new URL(request.url)
  const meterKey = url.searchParams.get("meterKey")?.trim()
  const range = parseRange(url.searchParams.get("range"))

  if (!meterKey) {
    return NextResponse.json({ error: "Missing meterKey" }, { status: 400 })
  }

  const summary = await getCustomerFlowSummary({
    customerId: session.customerId,
    unitId,
    meterKey,
    range,
  })

  if (!summary) {
    return NextResponse.json({ error: "Unit not found." }, { status: 404 })
  }

  return NextResponse.json({ summary })
}
