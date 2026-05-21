import type { Prisma } from "@prisma/client"

import type { FlowMeterMetrics, FlowMetersPayload } from "@/lib/flow/types"

type JsonObject = Record<string, unknown>

function isPlainObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

export function parseFlowMetricNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }

  if (typeof value === "string") {
    const parsed = Number.parseFloat(value)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }

  return null
}

function normalizeMeterName(raw: unknown) {
  return typeof raw === "string" && raw.trim() ? raw.trim() : undefined
}

function hasDirectFlowMetrics(raw: JsonObject) {
  return (
    parseFlowMetricNumber(raw["Flow Rate"]) != null ||
    parseFlowMetricNumber(raw.Totalize) != null
  )
}

function sanitizeFlowMeterMetrics(raw: JsonObject): FlowMeterMetrics {
  return {
    ...raw,
    ...(normalizeMeterName(raw.name) ? { name: normalizeMeterName(raw.name) } : {}),
    "Flow Rate": parseFlowMetricNumber(raw["Flow Rate"]),
    Totalize: parseFlowMetricNumber(raw.Totalize),
  }
}

function normalizedNestedFlowMeters(raw: JsonObject) {
  const meters = Object.entries(raw).reduce<FlowMetersPayload>((acc, [meterKey, value]) => {
    if (!isPlainObject(value) || !hasDirectFlowMetrics(value)) {
      return acc
    }

    acc[meterKey] = sanitizeFlowMeterMetrics(value)
    return acc
  }, {})

  return Object.keys(meters).length > 0 ? meters : null
}

export function normalizeIncomingFlowMeters(raw: unknown): FlowMetersPayload {
  if (!isPlainObject(raw)) {
    return {}
  }

  const nestedMeters = normalizedNestedFlowMeters(raw)
  if (nestedMeters) {
    return nestedMeters
  }

  if (hasDirectFlowMetrics(raw)) {
    return { flow: sanitizeFlowMeterMetrics(raw) }
  }

  return {}
}

export function readStoredFlowMeters(raw: Prisma.JsonValue | unknown): FlowMetersPayload {
  return normalizeIncomingFlowMeters(raw)
}

export function getFlowMetricValue(metrics: FlowMeterMetrics, fieldKey: string) {
  const exact = parseFlowMetricNumber(metrics[fieldKey])
  if (exact != null) {
    return exact
  }

  const wanted = fieldKey.trim().toLowerCase()
  for (const [key, value] of Object.entries(metrics)) {
    if (key.trim().toLowerCase() !== wanted) {
      continue
    }

    const parsed = parseFlowMetricNumber(value)
    if (parsed != null) {
      return parsed
    }
  }

  return null
}

export type FlowSeriesRow = {
  timestamp: Date | string
  payload: Prisma.JsonValue | unknown
}

export type FlowConsumptionRange = "24h" | "7d" | "30d"

export type FlowConsumptionSeriesPoint = {
  timestamp: string
  flowRate: number | null
  totalize: number | null
}

function asDate(value: Date | string) {
  return value instanceof Date ? value : new Date(value)
}

function getFlowSeriesPoints(rows: FlowSeriesRow[], meterKey: string) {
  return rows
    .map((row) => {
      const meter = readStoredFlowMeters(row.payload)[meterKey]
      if (!meter) {
        return null
      }

      return {
        timestamp: asDate(row.timestamp),
        flowRate: getFlowMetricValue(meter, "Flow Rate"),
        totalize: getFlowMetricValue(meter, "Totalize"),
      }
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
}

export function buildFlowConsumptionSeries(
  rows: FlowSeriesRow[],
  options: { meterKey: string }
) {
  const points = getFlowSeriesPoints(rows, options.meterKey)
  const totalizes = points
    .map((point) => point.totalize)
    .filter((value): value is number => value != null)
  const flowRates = points
    .map((point) => point.flowRate)
    .filter((value): value is number => value != null)

  const totalizeDelta =
    totalizes.length > 1
      ? Math.max(Math.max(...totalizes) - Math.min(...totalizes), 0)
      : 0

  const averageFlowRate =
    flowRates.length > 0
      ? flowRates.reduce((sum, value) => sum + value, 0) / flowRates.length
      : null

  return {
    totalizeDelta,
    averageFlowRate,
    points: points.map((point) => ({
      timestamp: point.timestamp.toISOString(),
      flowRate: point.flowRate,
      totalize: point.totalize,
    })) satisfies FlowConsumptionSeriesPoint[],
  }
}

function bucketStartAt(range: FlowConsumptionRange, now: Date) {
  if (range === "24h") {
    const start = new Date(now)
    start.setMinutes(0, 0, 0)
    start.setHours(start.getHours() - 23)
    return start
  }

  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (range === "7d" ? 6 : 29))
  return start
}

export function buildFlowConsumptionBuckets(
  rows: FlowSeriesRow[],
  options: {
    meterKey: string
    range: FlowConsumptionRange
    now?: Date
  }
) {
  const now = options.now ?? new Date()
  const startAt = bucketStartAt(options.range, now)
  const pointMap = getFlowSeriesPoints(rows, options.meterKey).filter(
    (point) => point.timestamp.getTime() >= startAt.getTime()
  )

  const buckets =
    options.range === "24h"
      ? Array.from({ length: 24 }, (_, index) => {
          const at = new Date(startAt)
          at.setHours(startAt.getHours() + index)
          return {
            start: at,
            end: new Date(at.getTime() + 60 * 60 * 1000),
          }
        })
      : Array.from({ length: options.range === "7d" ? 7 : 30 }, (_, index) => {
          const at = new Date(startAt)
          at.setDate(startAt.getDate() + index)
          return {
            start: at,
            end: new Date(at.getTime() + 24 * 60 * 60 * 1000),
          }
        })

  return buckets.map((bucket) => {
    const values = pointMap
      .filter(
        (point) =>
          point.timestamp.getTime() >= bucket.start.getTime() &&
          point.timestamp.getTime() < bucket.end.getTime() &&
          point.totalize != null
      )
      .map((point) => point.totalize as number)

    return {
      date: bucket.start.toISOString(),
      consumption:
        values.length > 1 ? Math.max(Math.max(...values) - Math.min(...values), 0) : 0,
    }
  })
}
