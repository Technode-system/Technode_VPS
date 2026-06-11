import { format } from "date-fns"

import {
  flowReportFileName,
  formatFlowReportTimestamp,
} from "@/components/customer/flow/reports/report-export"
import { getCustomerSessionFromCookies } from "@/lib/auth"
import {
  countCustomerFlowRawRows,
  streamCustomerFlowRawRows,
} from "@/lib/flow/queries"

const encoder = new TextEncoder()

function csvEscape(value: string) {
  if (value.includes('"') || value.includes(",") || value.includes("\n")) {
    return `"${value.replaceAll('"', '""')}"`
  }
  return value
}

function csvLine(values: string[]) {
  return `${values.map(csvEscape).join(",")}\n`
}

function fixed(value: number | null, digits: number) {
  return value == null ? "" : value.toFixed(digits)
}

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
  const dateRangeLabel =
    url.searchParams.get("dateRangeLabel")?.trim() ||
    (startAt && endAt
      ? `${format(startAt, "dd MMM yyyy")} - ${format(endAt, "dd MMM yyyy")}`
      : "Selected range")
  const generatedAt = new Date()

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

  const filename = flowReportFileName({
    unitId,
    meterKey,
    generatedAt,
    extension: "csv",
  })

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encoder.encode(csvLine(["Flow Raw Data Report"])))
      controller.enqueue(encoder.encode(csvLine([`Device: ${unitId}`])))
      controller.enqueue(encoder.encode(csvLine([`Meter: ${meterKey}`])))
      controller.enqueue(
        encoder.encode(csvLine([`Customer: ${session.companyName || "Technode"}`]))
      )
      controller.enqueue(encoder.encode(csvLine([`Date Range: ${dateRangeLabel}`])))
      controller.enqueue(
        encoder.encode(csvLine([`Total Records Exported: ${String(rowCount)}`]))
      )
      controller.enqueue(
        encoder.encode(csvLine([`Generated: ${format(generatedAt, "yyyy-MM-dd HH:mm:ss")}`]))
      )
      controller.enqueue(encoder.encode("\n"))
      controller.enqueue(
        encoder.encode(csvLine(["Timestamp", "Flow Rate", "Totalize"]))
      )

      try {
        for await (const row of streamCustomerFlowRawRows({
          customerId: session.customerId,
          unitId,
          meterKey,
          startAt,
          endAt,
        })) {
          controller.enqueue(
            encoder.encode(
              csvLine([
                formatFlowReportTimestamp(row.timestamp),
                fixed(row.flowRate, 3),
                fixed(row.totalize, 3),
              ])
            )
          )
        }

        controller.close()
      } catch (error) {
        controller.error(error)
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  })
}
