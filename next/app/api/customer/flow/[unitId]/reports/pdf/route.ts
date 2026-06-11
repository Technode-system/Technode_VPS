import { format } from "date-fns"
import { jsPDF } from "jspdf"

import {
  buildFlowRawReportModel,
  flowReportDateRangeLabel,
  flowReportFileName,
  formatFlowReportTimestamp,
  type FlowReportRow,
} from "@/components/customer/flow/reports/report-export"
import { getCustomerSessionFromCookies } from "@/lib/auth"
import {
  countCustomerFlowRawRows,
  streamCustomerFlowRawRows,
} from "@/lib/flow/queries"

export const runtime = "nodejs"

function parseDateAtStart(raw: string | null) {
  if (!raw) {
    return undefined
  }

  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) {
    return undefined
  }

  date.setHours(0, 0, 0, 0)
  return date
}

function parseDateAtEnd(raw: string | null) {
  if (!raw) {
    return undefined
  }

  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) {
    return undefined
  }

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

function fixed(value: number | null, digits: number) {
  return value == null ? "-" : value.toFixed(digits)
}

function drawWrappedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const lines = doc.splitTextToSize(text, maxWidth)
  doc.text(lines, x, y)
  return y + lines.length * lineHeight
}

function addFooter(doc: jsPDF) {
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const pageCount = doc.getNumberOfPages()

  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page)
    doc.setFontSize(9)
    doc.setTextColor(107, 114, 128)
    doc.text("Technode Flow Reports", 12, pageHeight - 8)
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - 30, pageHeight - 8)
  }
}

function drawSummaryTable(doc: jsPDF, entries: Array<[string, string]>, startY: number) {
  const margin = 12
  const pageHeight = doc.internal.pageSize.getHeight()
  const leftWidth = 78
  const rowHeight = 8
  let y = startY

  doc.setFontSize(13)
  doc.setTextColor(17, 24, 39)
  doc.text("Summary Metrics", margin, y)
  y += 6

  for (const [label, value] of entries) {
    if (y + rowHeight > pageHeight - 16) {
      doc.addPage()
      y = 12
    }

    doc.setFillColor(243, 244, 246)
    doc.rect(margin, y - 5, leftWidth, rowHeight, "F")
    doc.rect(margin + leftWidth, y - 5, 80, rowHeight)
    doc.rect(margin, y - 5, leftWidth, rowHeight)

    doc.setFont("helvetica", "bold")
    doc.setFontSize(10)
    doc.setTextColor(17, 24, 39)
    doc.text(label, margin + 2, y)

    doc.setFont("helvetica", "normal")
    doc.text(value, margin + leftWidth + 2, y)
    y += rowHeight
  }

  return y + 4
}

function drawTable({
  doc,
  rows,
  startY,
}: {
  doc: jsPDF
  rows: FlowReportRow[]
  startY: number
}) {
  const margin = 12
  const pageHeight = doc.internal.pageSize.getHeight()
  const headers = ["Timestamp", "Flow Rate", "Totalize"]
  const widths = [78, 48, 48]
  const rowHeight = 7
  let y = startY

  const drawHeader = () => {
    doc.setFont("helvetica", "bold")
    doc.setFontSize(13)
    doc.setTextColor(17, 24, 39)
    doc.text("Raw Data Table", margin, y)
    y += 4

    doc.setFont("helvetica", "bold")
    doc.setFontSize(8)
    let x = margin
    for (let index = 0; index < headers.length; index += 1) {
      const header = headers[index]
      const width = widths[index] ?? 40
      doc.setFillColor(226, 232, 240)
      doc.rect(x, y, width, rowHeight, "F")
      doc.rect(x, y, width, rowHeight)
      doc.text(header, x + 2, y + 4.5)
      x += width
    }
    y += rowHeight
  }

  drawHeader()

  if (rows.length === 0) {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(9)
    doc.text("No rows available in the selected range.", margin, y + 6)
    return
  }

  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  for (const row of rows) {
    if (y + rowHeight > pageHeight - 16) {
      doc.addPage()
      y = 12
      drawHeader()
      doc.setFont("helvetica", "normal")
      doc.setFontSize(8)
    }

    const values = [
      formatFlowReportTimestamp(row.timestamp),
      fixed(row.flowRate, 3),
      fixed(row.totalize, 3),
    ]

    let x = margin
    for (let index = 0; index < values.length; index += 1) {
      const value = values[index] ?? ""
      const width = widths[index] ?? 40
      doc.rect(x, y, width, rowHeight)
      doc.text(value, x + 2, y + 4.5)
      x += width
    }

    y += rowHeight
  }
}

async function collectRows({
  customerId,
  unitId,
  meterKey,
  startAt,
  endAt,
}: {
  customerId: number
  unitId: string
  meterKey: string
  startAt?: Date
  endAt?: Date
}) {
  const rows: FlowReportRow[] = []

  for await (const row of streamCustomerFlowRawRows({
    customerId,
    unitId,
    meterKey,
    startAt,
    endAt,
  })) {
    rows.push({
      timestamp: row.timestamp,
      flowRate: row.flowRate,
      totalize: row.totalize,
    })
  }

  return rows
}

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
  const meterKey = url.searchParams.get("meterKey")?.trim()

  if (!meterKey) {
    return Response.json({ error: "Missing meterKey" }, { status: 400 })
  }

  const reportRange = url.searchParams.get("reportRange")
  const parsedRange = parseWindowDates(reportRange)
  const startAt = parseDateAtStart(url.searchParams.get("startDate")) ?? parsedRange.startAt
  const endAt = parseDateAtEnd(url.searchParams.get("endDate")) ?? parsedRange.endAt
  const rowCount = await countCustomerFlowRawRows({
    customerId: session.customerId,
    unitId,
    meterKey,
    startAt,
    endAt,
  })

  if (rowCount == null) {
    return Response.json({ error: "Unit not found." }, { status: 404 })
  }

  const rows = await collectRows({
    customerId: session.customerId,
    unitId,
    meterKey,
    startAt,
    endAt,
  })

  const generatedAt = new Date()
  const rawReport = buildFlowRawReportModel(rows)
  const dateRangeLabel =
    url.searchParams.get("dateRangeLabel")?.trim() || flowReportDateRangeLabel(rawReport.rows)
  const filename = flowReportFileName({
    unitId,
    meterKey,
    generatedAt,
    extension: "pdf",
  })

  const doc = new jsPDF({ unit: "mm", format: "a4" })
  const margin = 12
  const pageWidth = doc.internal.pageSize.getWidth()
  let y = 16

  doc.setFont("helvetica", "bold")
  doc.setFontSize(20)
  doc.setTextColor(15, 23, 42)
  doc.text("Flow Raw Data Report", margin, y)
  y += 8

  doc.setFont("helvetica", "normal")
  doc.setFontSize(10)
  y = drawWrappedText(doc, `Device: ${unitId}`, margin, y, pageWidth - margin * 2, 4.5)
  y = drawWrappedText(doc, `Meter: ${meterKey}`, margin, y, pageWidth - margin * 2, 4.5)
  y = drawWrappedText(
    doc,
    `Customer: ${session.companyName || "Technode"}`,
    margin,
    y,
    pageWidth - margin * 2,
    4.5
  )
  y = drawWrappedText(doc, `Date Range: ${dateRangeLabel}`, margin, y, pageWidth - margin * 2, 4.5)
  y = drawWrappedText(
    doc,
    `Generated: ${format(generatedAt, "yyyy-MM-dd HH:mm:ss")}`,
    margin,
    y,
    pageWidth - margin * 2,
    4.5
  )
  y += 4

  y = drawSummaryTable(
    doc,
    [
      ["Rows", String(rowCount)],
      ["Average Flow Rate", fixed(rawReport.averageFlowRate, 3)],
      ["Peak Flow Rate", fixed(rawReport.peakFlowRate, 3)],
      ["Totalize Delta", fixed(rawReport.totalizeDelta, 3)],
      ["Latest Totalize", fixed(rawReport.latestTotalize, 3)],
    ],
    y
  )

  drawTable({
    doc,
    rows: rawReport.rows,
    startY: y,
  })

  addFooter(doc)

  return new Response(doc.output("arraybuffer"), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  })
}
