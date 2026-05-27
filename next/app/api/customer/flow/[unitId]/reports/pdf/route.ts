import { format } from "date-fns"
import { jsPDF } from "jspdf"

import { getCustomerSessionFromCookies } from "@/lib/auth"
import { streamCustomerFlowRawRows } from "@/lib/flow/queries"

function parseDateAtStart(raw: string | null) {
  if (!raw) return undefined
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return undefined
  date.setHours(0, 0, 0, 0)
  return date
}

function parseDateAtEnd(raw: string | null) {
  if (!raw) return undefined
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return undefined
  date.setHours(23, 59, 59, 999)
  return date
}

function parseWindowDates(raw: string | null) {
  if (!raw) {
    return { startAt: undefined, endAt: undefined }
  }

  const now = new Date()
  if (raw === "24h") {
    return {
      startAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
      endAt: now,
    }
  }

  if (raw === "7d") {
    return {
      startAt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
      endAt: now,
    }
  }

  if (raw === "30d") {
    return {
      startAt: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
      endAt: now,
    }
  }

  return { startAt: undefined, endAt: undefined }
}

export const runtime = "nodejs"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ unitId: string }> }
) {
  const session = await getCustomerSessionFromCookies()
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { unitId } = await params
  const url = new URL(request.url)
  const meterKey = url.searchParams.get("meterKey")?.trim() || "flow"

  const reportRange = url.searchParams.get("reportRange")
  const parsedRange = parseWindowDates(reportRange)
  const startAt = parseDateAtStart(url.searchParams.get("startDate")) ?? parsedRange.startAt
  const endAt = parseDateAtEnd(url.searchParams.get("endDate")) ?? parsedRange.endAt

  const rows: Array<{ timestamp: string; flowRate: number | null; totalize: number | null }> = []
  for await (const row of streamCustomerFlowRawRows({
    customerId: session.customerId,
    unitId,
    meterKey,
    startAt,
    endAt,
  })) {
    rows.push(row)
  }

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true })
  let y = 12

  doc.setFont("helvetica", "bold")
  doc.setFontSize(16)
  doc.text("Flow Meter Report", 12, y)
  y += 8

  doc.setFont("helvetica", "normal")
  doc.setFontSize(10)
  doc.text(`Unit: ${unitId}`, 12, y)
  y += 5
  doc.text(`Customer: ${session.companyName || "Technode"}`, 12, y)
  y += 5
  doc.text(`Generated: ${format(new Date(), "yyyy-MM-dd HH:mm:ss")}`, 12, y)
  y += 8

  doc.setFont("helvetica", "bold")
  doc.text("Timestamp", 12, y)
  doc.text("Flow Rate", 92, y)
  doc.text("Totalize", 142, y)
  y += 5

  doc.setFont("helvetica", "normal")
  for (const row of rows.slice(-120)) {
    if (y > 280) {
      doc.addPage()
      y = 12
    }

    doc.text(format(new Date(row.timestamp), "yyyy-MM-dd HH:mm:ss"), 12, y)
    doc.text(row.flowRate == null ? "-" : row.flowRate.toFixed(3), 92, y)
    doc.text(row.totalize == null ? "-" : row.totalize.toFixed(3), 142, y)
    y += 5
  }

  const fileName = `Flow_Report_${unitId}_${format(new Date(), "yyyy-MM-dd")}.pdf`
  const bytes = doc.output("arraybuffer")

  return new Response(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  })
}
