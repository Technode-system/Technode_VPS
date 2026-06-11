import { format } from "date-fns"

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const REPORT_PREVIEW_LIMIT = 50

export type FlowReportRange = "24h" | "7d" | "30d" | "custom"
export type FlowReportExportFormat = "csv" | "pdf"

export type FlowReportRow = {
  timestamp: string
  flowRate: number | null
  totalize: number | null
}

export type FlowRawReportModel = {
  rows: FlowReportRow[]
  previewRows: FlowReportRow[]
  averageFlowRate: number | null
  peakFlowRate: number | null
  totalizeDelta: number | null
  latestTotalize: number | null
}

function parseTimestamp(value: string) {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function orderedRows(rows: FlowReportRow[]) {
  return rows
    .slice()
    .sort((left, right) => {
      const leftMs = parseTimestamp(left.timestamp)?.getTime() ?? 0
      const rightMs = parseTimestamp(right.timestamp)?.getTime() ?? 0
      return leftMs - rightMs
    })
}

function rowsFromRecentWindow(rows: FlowReportRow[], windowMs: number) {
  if (rows.length === 0) {
    return []
  }

  const sorted = orderedRows(rows)
  const latest = parseTimestamp(sorted[sorted.length - 1]?.timestamp ?? "")
  if (!latest) {
    return sorted
  }

  const startMs = latest.getTime() - windowMs
  return sorted.filter((row) => {
    const at = parseTimestamp(row.timestamp)
    return at ? at.getTime() >= startMs && at.getTime() <= latest.getTime() : false
  })
}

function rowsFromCustomRange(
  rows: FlowReportRow[],
  customStartDate: Date | undefined,
  customEndDate: Date | undefined
) {
  if (!customStartDate || !customEndDate) {
    return orderedRows(rows)
  }

  const start = new Date(customStartDate)
  start.setHours(0, 0, 0, 0)
  const end = new Date(customEndDate)
  end.setHours(23, 59, 59, 999)

  return orderedRows(rows).filter((row) => {
    const at = parseTimestamp(row.timestamp)
    if (!at) {
      return false
    }

    const timestamp = at.getTime()
    return timestamp >= start.getTime() && timestamp <= end.getTime()
  })
}

function average(values: number[]) {
  if (values.length === 0) {
    return null
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function maximum(values: number[]) {
  if (values.length === 0) {
    return null
  }

  return Math.max(...values)
}

function firstNumber(values: Array<number | null>) {
  for (const value of values) {
    if (value != null) {
      return value
    }
  }

  return null
}

function lastNumber(values: Array<number | null>) {
  for (let index = values.length - 1; index >= 0; index -= 1) {
    const value = values[index]
    if (value != null) {
      return value
    }
  }

  return null
}

function sanitizeFileSegment(value: string) {
  const sanitized = value.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "")
  return sanitized || "device"
}

export function selectFlowReportRows({
  rows,
  reportRange,
  customStartDate,
  customEndDate,
}: {
  rows: FlowReportRow[]
  reportRange: FlowReportRange
  customStartDate: Date | undefined
  customEndDate: Date | undefined
}) {
  if (reportRange === "24h") {
    return rowsFromRecentWindow(rows, DAY_MS)
  }
  if (reportRange === "7d") {
    return rowsFromRecentWindow(rows, 7 * DAY_MS)
  }
  if (reportRange === "30d") {
    return rowsFromRecentWindow(rows, 30 * DAY_MS)
  }

  return rowsFromCustomRange(rows, customStartDate, customEndDate)
}

export function buildFlowRawReportModel(rows: FlowReportRow[]): FlowRawReportModel {
  const sortedRows = orderedRows(rows)
  const flowRates = sortedRows
    .map((row) => row.flowRate)
    .filter((value): value is number => value != null)
  const totalizeValues = sortedRows.map((row) => row.totalize)
  const firstTotalize = firstNumber(totalizeValues)
  const lastTotalize = lastNumber(totalizeValues)

  return {
    rows: sortedRows,
    previewRows: sortedRows.slice(-REPORT_PREVIEW_LIMIT),
    averageFlowRate: average(flowRates),
    peakFlowRate: maximum(flowRates),
    totalizeDelta:
      firstTotalize != null && lastTotalize != null
        ? Math.max(lastTotalize - firstTotalize, 0)
        : null,
    latestTotalize: lastTotalize,
  }
}

export function flowReportDateRangeLabel(rows: FlowReportRow[]) {
  if (rows.length === 0) {
    return "Selected range"
  }

  const first = parseTimestamp(rows[0]?.timestamp ?? "")
  const last = parseTimestamp(rows[rows.length - 1]?.timestamp ?? "")

  if (!first || !last) {
    return "Selected range"
  }

  return `${format(first, "dd MMM yyyy HH:mm")} - ${format(last, "dd MMM yyyy HH:mm")}`
}

export function flowReportFileName({
  unitId,
  meterKey,
  generatedAt,
  extension,
}: {
  unitId: string
  meterKey: string
  generatedAt: Date
  extension: FlowReportExportFormat
}) {
  const day = format(generatedAt, "yyyy-MM-dd")
  return `Flow_Raw_Data_${sanitizeFileSegment(unitId)}_${sanitizeFileSegment(meterKey)}_${day}.${extension}`
}

export function formatFlowReportTimestamp(value: string) {
  const parsed = parseTimestamp(value)
  if (!parsed) {
    return value
  }

  return format(parsed, "yyyy-MM-dd HH:mm:ss")
}
