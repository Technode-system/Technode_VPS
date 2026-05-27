import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"

import { getCustomerSessionFromCookies } from "@/lib/auth"
import {
  createFlowAlertRule,
  listFlowAlertRules,
} from "@/lib/flow-alerts/store"
import { parseFlowRulePayload } from "@/lib/flow-alerts/http"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ unitId: string }> }
) {
  const session = await getCustomerSessionFromCookies()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { unitId } = await params
  const rows = await listFlowAlertRules(session.customerId)
  return NextResponse.json({ rows: rows.filter((row) => row.unitId === unitId) })
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ unitId: string }> }
) {
  const session = await getCustomerSessionFromCookies()
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { unitId } = await params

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

  try {
    const rule = await createFlowAlertRule({
      customerId: session.customerId,
      ...parsed.value,
    })

    return NextResponse.json({ rule }, { status: 201 })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Duplicate rule data for this customer." }, { status: 409 })
    }

    return NextResponse.json({ error: "Unable to create alert rule" }, { status: 500 })
  }
}
