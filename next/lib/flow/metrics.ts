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
    const text = value.trim()
    // Require the whole reading to be a decimal number, rather than accepting
    // a numeric prefix such as "12 litres", "1,000" or "2e+".
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) {
      return null
    }
    const parsed = Number(text)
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

function readTargetMeters(
  payload: Prisma.JsonValue | unknown,
  meterKey?: string
) {
  const meters = readStoredFlowMeters(payload)

  if (meterKey) {
    const meter = meters[meterKey]
    return meter ? [[meterKey, meter] as const] : []
  }

  return Object.entries(meters)
}

function getFlowSeriesPoints(rows: FlowSeriesRow[], meterKey?: string) {
  return rows
    .map((row) => {
      const targetMeters = readTargetMeters(row.payload, meterKey)
      if (targetMeters.length === 0) {
        return null
      }

      const flowRates = targetMeters
        .map(([, meter]) => getFlowMetricValue(meter, "Flow Rate"))
        .filter((value): value is number => value != null)
      const totalizes = targetMeters
        .map(([, meter]) => getFlowMetricValue(meter, "Totalize"))
        .filter((value): value is number => value != null)

      return {
        timestamp: asDate(row.timestamp),
        flowRate:
          flowRates.length > 0
            ? flowRates.reduce((sum, value) => sum + value, 0) / flowRates.length
            : null,
        totalize:
          totalizes.length > 0
            ? totalizes.reduce((sum, value) => sum + value, 0)
            : null,
      }
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
}

function sumMeterTotalizeDeltas(rows: FlowSeriesRow[], meterKey?: string) {
  const valuesByMeter = new Map<string, number[]>()

  for (const row of rows) {
    for (const [key, meter] of readTargetMeters(row.payload, meterKey)) {
      const totalize = getFlowMetricValue(meter, "Totalize")
      if (totalize == null) {
        continue
      }

      const values = valuesByMeter.get(key) ?? []
      values.push(totalize)
      valuesByMeter.set(key, values)
    }
  }

  return Array.from(valuesByMeter.values()).reduce((sum, values) => {
    if (values.length <= 1) {
      return sum
    }

    return sum + Math.max(Math.max(...values) - Math.min(...values), 0)
  }, 0)
}

export function buildFlowConsumptionSeries(
  rows: FlowSeriesRow[],
  options: { meterKey?: string }
) {
  const points = getFlowSeriesPoints(rows, options.meterKey)
  const flowRates = points
    .map((point) => point.flowRate)
    .filter((value): value is number => value != null)

  const totalizeDelta = sumMeterTotalizeDeltas(rows, options.meterKey)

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
    meterKey?: string
    range: FlowConsumptionRange
    now?: Date
  }
) {
  const now = options.now ?? new Date()
  const startAt = bucketStartAt(options.range, now)
  const rangedRows = rows.filter((row) => asDate(row.timestamp).getTime() >= startAt.getTime())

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
    return {
      date: bucket.start.toISOString(),
      consumption: sumMeterTotalizeDeltas(
        rangedRows.filter((row) => {
          const timestamp = asDate(row.timestamp).getTime()
          return (
            timestamp >= bucket.start.getTime() &&
            timestamp < bucket.end.getTime()
          )
        }),
        options.meterKey
      ),
    }
  })
}
