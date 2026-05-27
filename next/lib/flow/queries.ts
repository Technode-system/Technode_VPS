import { Prisma } from "@prisma/client"

import { prisma } from "@/lib/prisma"

function asNumber(value: { toString(): string } | null | undefined) {
  return value ? Number(value.toString()) : null
}

type JsonObject = Record<string, unknown>

function isPlainObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function finiteMetric(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

type MetricValue = {
  key: string
  label: string
  order: number
  value: number | null
}

type MeterEntry = {
  meterKey: string
  name: string
  label: string | null
  metrics: MetricValue[]
}

function meterEntriesFromPayload(
  raw: unknown,
  labelMap?: Map<string, string | null>
): MeterEntry[] {
  if (!isPlainObject(raw)) {
    return []
  }

  return Object.entries(raw)
    .filter(([, value]) => isPlainObject(value))
    .map(([meterKey, meterPayload]) => {
      const payload = meterPayload as JsonObject
      const metrics = Object.entries(payload)
        .filter(([key]) => key !== "name")
        .map(([key, value], index) => ({
          key,
          label: key,
          order: index,
          value: finiteMetric(value),
        }))

      const meterName =
        typeof payload.name === "string" && payload.name.trim()
          ? payload.name.trim()
          : "Flow Meter"

      return {
        meterKey,
        name: meterName,
        label: labelMap?.get(meterKey) ?? null,
        metrics,
      }
    })
}

function buildMeterLabelMap(labels: Array<{ meter_key: string; label: string }>) {
  const map = new Map<string, string | null>()
  for (const row of labels) {
    map.set(row.meter_key, row.label)
  }
  return map
}

function normalizeStatus(raw: string | null | undefined) {
  if (!raw) {
    return null
  }

  const normalized = raw.trim().toLowerCase()
  if (normalized === "online" || normalized === "offline") {
    return normalized
  }

  return null
}

const DATA_FRESH_TIMEOUT_MS = 2 * 60 * 1000

function isFresh(timestamp: Date | null | undefined) {
  if (!timestamp) {
    return false
  }

  return Date.now() - timestamp.getTime() <= DATA_FRESH_TIMEOUT_MS
}

function inferUnitStatus(unit: {
  last_status: string | null
  last_seen_at: Date | null
}) {
  const normalized = normalizeStatus(unit.last_status)
  if (normalized === "offline") {
    return "Offline"
  }

  if (normalized === "online" && isFresh(unit.last_seen_at)) {
    return "Online"
  }

  if (isFresh(unit.last_seen_at)) {
    return "Online"
  }

  return "Offline"
}

function inferLogStatus(statusValue: string | null, rawPayload: unknown) {
  const fromStatus = normalizeStatus(statusValue)
  if (fromStatus === "online") {
    return "Online"
  }
  if (fromStatus === "offline") {
    return "Offline"
  }

  if (isPlainObject(rawPayload)) {
    const rawStatus = normalizeStatus(
      typeof rawPayload.Status === "string" ? rawPayload.Status : null
    )
    if (rawStatus === "online") {
      return "Online"
    }
    if (rawStatus === "offline") {
      return "Offline"
    }
  }

  return "Unknown"
}

function metricValue(meter: MeterEntry | null, key: string) {
  if (!meter) {
    return null
  }

  return meter.metrics.find((metric) => metric.key === key)?.value ?? null
}

function findMeter(meters: MeterEntry[], meterKey: string) {
  return meters.find((meter) => meter.meterKey === meterKey) ?? null
}

function parseFlowDataFromRawPayload(payload: Prisma.JsonValue) {
  if (!isPlainObject(payload)) {
    return { flowRate: null, totalize: null }
  }

  const data = payload.data
  if (!isPlainObject(data)) {
    return { flowRate: null, totalize: null }
  }

  return {
    flowRate: finiteMetric(data["Flow Rate"]),
    totalize: finiteMetric(data.Totalize),
  }
}

export async function getAdminFlowUnitsFiltered({
  assignment = "all",
  customerId,
}: {
  assignment?: "all" | "assigned" | "unassigned"
  customerId?: number
}) {
  const where: Prisma.FlowUnitWhereInput = {}

  if (assignment === "assigned") {
    where.customer_id = { not: null }
  } else if (assignment === "unassigned") {
    where.customer_id = null
  }

  if (typeof customerId === "number" && !Number.isNaN(customerId)) {
    where.customer_id = customerId
  }

  const units = await prisma.flowUnit.findMany({
    where,
    orderBy: [{ last_seen_at: "desc" }, { unit_id: "asc" }],
    include: {
      customer: {
        select: {
          customer_representative: true,
          company: {
            select: {
              name: true,
            },
          },
        },
      },
      logs: {
        where: { message_type: "data" },
        orderBy: [{ device_timestamp: "desc" }, { created_at: "desc" }],
        take: 1,
      },
    },
  })

  return units.map((unit) => ({
    id: unit.id.toString(),
    unitId: unit.unit_id,
    customerName: unit.customer?.customer_representative ?? null,
    companyName: unit.customer?.company?.name ?? null,
    locationLabel: unit.location_label,
    status: inferUnitStatus(unit),
    lastSeenAt: unit.last_seen_at?.toISOString() ?? null,
    latestLog: {
      meterArray: meterEntriesFromPayload(unit.logs[0]?.data_payload),
    },
  }))
}

export async function getAdminFlowCustomersWithUnits() {
  const rows = await prisma.customer.findMany({
    where: {
      flow_units: {
        some: {},
      },
    },
    orderBy: [{ customer_id: "asc" }],
    select: {
      customer_id: true,
      customer_representative: true,
      company: {
        select: {
          name: true,
        },
      },
      _count: {
        select: {
          flow_units: true,
        },
      },
    },
  })

  return rows.map((row) => ({
    customerId: row.customer_id,
    customerName: row.customer_representative ?? `Customer ${row.customer_id}`,
    companyName: row.company.name,
    unitCount: row._count.flow_units,
  }))
}

export async function getAdminFlowUnit(unitId: string) {
  const unit = await prisma.flowUnit.findFirst({
    where: { unit_id: unitId },
    include: {
      logs: {
        orderBy: [{ device_timestamp: "desc" }, { created_at: "desc" }],
        take: 200,
      },
    },
  })

  if (!unit) {
    return null
  }

  const knownMeterMap = new Map<string, MeterEntry>()

  for (const log of unit.logs) {
    const meters = meterEntriesFromPayload(log.data_payload)
    for (const meter of meters) {
      if (!knownMeterMap.has(meter.meterKey)) {
        knownMeterMap.set(meter.meterKey, meter)
      }
    }
  }

  return {
    id: unit.id.toString(),
    unitId: unit.unit_id,
    displayName: unit.display_name,
    status: inferUnitStatus(unit),
    locationLabel: unit.location_label,
    latitude: asNumber(unit.latitude),
    longitude: asNumber(unit.longitude),
    customerId: unit.customer_id,
    deviceType: unit.device_type,
    topicPath: unit.topic_path,
    lastSeenAt: unit.last_seen_at?.toISOString() ?? null,
    logs: unit.logs.map((log) => ({
      id: log.id.toString(),
      messageType: log.message_type,
      deviceTimestamp: log.device_timestamp.toISOString(),
      status: inferLogStatus(log.status_value, log.raw_payload),
      meters: meterEntriesFromPayload(log.data_payload),
    })),
    meters: Array.from(knownMeterMap.values()),
  }
}

export async function getCustomerFlowUnits(customerId: number) {
  const units = await prisma.flowUnit.findMany({
    where: { customer_id: customerId },
    orderBy: [{ last_seen_at: "desc" }, { unit_id: "asc" }],
    include: {
      logs: {
        where: { message_type: "data" },
        orderBy: [{ device_timestamp: "desc" }, { created_at: "desc" }],
        take: 1,
      },
    },
  })

  return units.map((unit) => {
    const latestMeters = meterEntriesFromPayload(unit.logs[0]?.data_payload)

    return {
      id: unit.id.toString(),
      unitId: unit.unit_id,
      displayName: unit.display_name,
      status: inferUnitStatus(unit),
      locationLabel: unit.location_label,
      latitude: asNumber(unit.latitude),
      longitude: asNumber(unit.longitude),
      deviceType: unit.device_type,
      lastSeenAt: unit.last_seen_at?.toISOString() ?? null,
      meterCount: latestMeters.length,
    }
  })
}

export async function getCustomerFlowUnitDetail({
  customerId,
  unitId,
}: {
  customerId: number
  unitId: string
}) {
  const unit = await prisma.flowUnit.findFirst({
    where: { unit_id: unitId, customer_id: customerId },
    include: {
      meter_labels: {
        select: {
          meter_key: true,
          label: true,
        },
      },
      logs: {
        where: { message_type: "data" },
        orderBy: [{ device_timestamp: "desc" }, { created_at: "desc" }],
        take: 80,
      },
    },
  })

  if (!unit) {
    return null
  }

  const latestDataLog = unit.logs[0] ?? null
  const meterLabelMap = buildMeterLabelMap(unit.meter_labels)

  return {
    id: unit.id.toString(),
    unitId: unit.unit_id,
    displayName: unit.display_name,
    status: inferUnitStatus(unit),
    locationLabel: unit.location_label,
    latitude: asNumber(unit.latitude),
    longitude: asNumber(unit.longitude),
    deviceType: unit.device_type,
    lastSeenAt: unit.last_seen_at?.toISOString() ?? null,
    latestMeters: latestDataLog
      ? meterEntriesFromPayload(latestDataLog.data_payload, meterLabelMap)
      : [],
    logs: unit.logs.map((log) => ({
      id: log.id.toString(),
      deviceTimestamp: log.device_timestamp.toISOString(),
      status: inferLogStatus(log.status_value, log.raw_payload),
      meters: meterEntriesFromPayload(log.data_payload, meterLabelMap),
    })),
  }
}

type FlowLogsRange = {
  startAt?: Date
  endAt?: Date
}

function buildDeviceTimestampFilter({ startAt, endAt }: FlowLogsRange) {
  if (!startAt && !endAt) {
    return undefined
  }

  return {
    ...(startAt ? { gte: startAt } : {}),
    ...(endAt ? { lte: endAt } : {}),
  }
}

async function getCustomerUnitForLogs({
  customerId,
  unitId,
}: {
  customerId: number
  unitId: string
}) {
  return prisma.flowUnit.findFirst({
    where: { unit_id: unitId, customer_id: customerId },
    select: { id: true, unit_id: true },
  })
}

export type CustomerFlowLogsPage = {
  logs: Array<{
    id: string
    deviceTimestamp: string
    status: string
    meters: MeterEntry[]
  }>
  nextCursor: string | null
  hasMore: boolean
}

export async function getCustomerFlowLogsPage({
  customerId,
  unitId,
  cursor,
  limit,
}: {
  customerId: number
  unitId: string
  cursor?: string | null
  limit: number
}): Promise<CustomerFlowLogsPage | null> {
  const unit = await getCustomerUnitForLogs({ customerId, unitId })
  if (!unit) {
    return null
  }

  const normalizedLimit = Math.min(Math.max(Math.floor(limit), 1), 200)
  let cursorId: bigint | null = null
  if (cursor) {
    try {
      cursorId = BigInt(cursor)
    } catch {
      throw new Error("Invalid logs cursor")
    }
  }

  const rows = await prisma.flowLog.findMany({
    where: {
      flow_unit_id: unit.id,
      message_type: "data",
      ...(cursorId ? { id: { lt: cursorId } } : {}),
    },
    orderBy: [{ id: "desc" }],
    take: normalizedLimit + 1,
    select: {
      id: true,
      device_timestamp: true,
      status_value: true,
      raw_payload: true,
      data_payload: true,
    },
  })

  const hasMore = rows.length > normalizedLimit
  const pageRows = hasMore ? rows.slice(0, normalizedLimit) : rows

  return {
    logs: pageRows.map((log) => ({
      id: log.id.toString(),
      deviceTimestamp: log.device_timestamp.toISOString(),
      status: inferLogStatus(log.status_value, log.raw_payload),
      meters: meterEntriesFromPayload(log.data_payload),
    })),
    nextCursor:
      hasMore && pageRows.length > 0
        ? pageRows[pageRows.length - 1]?.id.toString() ?? null
        : null,
    hasMore,
  }
}

export type CustomerFlowRawCsvRow = {
  timestamp: string
  flowRate: number | null
  totalize: number | null
}

function mapRawCsvRow({
  log,
  meterKey,
}: {
  log: {
    device_timestamp: Date
    data_payload: Prisma.JsonValue
  }
  meterKey: string
}) {
  const meter = findMeter(meterEntriesFromPayload(log.data_payload), meterKey)
  if (!meter) {
    return null
  }

  return {
    timestamp: log.device_timestamp.toISOString(),
    flowRate: metricValue(meter, "Flow Rate"),
    totalize: metricValue(meter, "Totalize"),
  } satisfies CustomerFlowRawCsvRow
}

export async function countCustomerFlowRawRows({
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
}): Promise<number | null> {
  const unit = await getCustomerUnitForLogs({ customerId, unitId })
  if (!unit) {
    return null
  }

  const deviceTimestampFilter = buildDeviceTimestampFilter({ startAt, endAt })

  const rows = await prisma.flowLog.findMany({
    where: {
      flow_unit_id: unit.id,
      message_type: "data",
      ...(deviceTimestampFilter ? { device_timestamp: deviceTimestampFilter } : {}),
    },
    orderBy: [{ id: "asc" }],
    select: {
      id: true,
      device_timestamp: true,
      data_payload: true,
    },
  })

  let count = 0
  for (const log of rows) {
    if (mapRawCsvRow({ log, meterKey })) {
      count += 1
    }
  }

  return count
}

export async function* streamCustomerFlowRawRows({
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
}): AsyncGenerator<CustomerFlowRawCsvRow, void, void> {
  const unit = await getCustomerUnitForLogs({ customerId, unitId })
  if (!unit) {
    return
  }

  const deviceTimestampFilter = buildDeviceTimestampFilter({ startAt, endAt })

  const rows = await prisma.flowLog.findMany({
    where: {
      flow_unit_id: unit.id,
      message_type: "data",
      ...(deviceTimestampFilter ? { device_timestamp: deviceTimestampFilter } : {}),
    },
    orderBy: [{ id: "asc" }],
    select: {
      id: true,
      device_timestamp: true,
      data_payload: true,
    },
  })

  for (const log of rows) {
    const row = mapRawCsvRow({ log, meterKey })
    if (row) {
      yield row
    }
  }
}

function getRangeStart(range: "24h" | "7d" | "30d") {
  const now = Date.now()
  if (range === "24h") {
    return new Date(now - 24 * 60 * 60 * 1000)
  }
  if (range === "7d") {
    return new Date(now - 7 * 24 * 60 * 60 * 1000)
  }

  return new Date(now - 30 * 24 * 60 * 60 * 1000)
}

export async function getCustomerFlowSummary({
  customerId,
  unitId,
  range,
}: {
  customerId: number
  unitId: string
  range: "24h" | "7d" | "30d"
}) {
  const unit = await getCustomerUnitForLogs({ customerId, unitId })
  if (!unit) {
    return null
  }

  const logs = await prisma.flowLog.findMany({
    where: {
      flow_unit_id: unit.id,
      message_type: "data",
      device_timestamp: {
        gte: getRangeStart(range),
      },
    },
    orderBy: [{ device_timestamp: "asc" }, { created_at: "asc" }],
    select: {
      device_timestamp: true,
      raw_payload: true,
    },
  })

  const points = logs.map((log) => {
    const parsed = parseFlowDataFromRawPayload(log.raw_payload)
    return {
      timestamp: log.device_timestamp.toISOString(),
      flowRate: parsed.flowRate,
      totalize: parsed.totalize,
    }
  })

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
    points,
  }
}

export async function getCustomerFlowDashboardData({
  customerId,
  unitId,
}: {
  customerId: number
  unitId: string
}) {
  const unit = await getCustomerUnitForLogs({ customerId, unitId })
  if (!unit) {
    return null
  }

  const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const logs = await prisma.flowLog.findMany({
    where: {
      flow_unit_id: unit.id,
      message_type: "data",
      device_timestamp: {
        gte: weekStart,
      },
    },
    orderBy: [{ device_timestamp: "asc" }, { created_at: "asc" }],
    select: {
      device_timestamp: true,
      raw_payload: true,
      status_value: true,
    },
  })

  const dayMap = new Map<string, number[]>()
  let minTotalize: number | null = null
  let maxTotalize: number | null = null

  for (const log of logs) {
    const parsed = parseFlowDataFromRawPayload(log.raw_payload)
    const dayKey = log.device_timestamp.toISOString().slice(0, 10)
    if (!dayMap.has(dayKey)) {
      dayMap.set(dayKey, [])
    }

    if (parsed.totalize != null) {
      dayMap.get(dayKey)?.push(parsed.totalize)
      minTotalize = minTotalize == null ? parsed.totalize : Math.min(minTotalize, parsed.totalize)
      maxTotalize = maxTotalize == null ? parsed.totalize : Math.max(maxTotalize, parsed.totalize)
    }
  }

  const daily = Array.from(dayMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, values]) => ({
      date,
      consumption:
        values.length > 1 ? Math.max(Math.max(...values) - Math.min(...values), 0) : 0,
    }))

  const weekConsumption =
    minTotalize != null && maxTotalize != null ? Math.max(maxTotalize - minTotalize, 0) : 0

  const todayKey = new Date().toISOString().slice(0, 10)
  const todayConsumption = daily.find((row) => row.date === todayKey)?.consumption ?? 0

  return {
    daily,
    weekConsumption,
    todayConsumption,
  }
}

export async function getCustomerFlowCurrentHourlyStats({
  customerId,
  unitId,
}: {
  customerId: number
  unitId: string
}) {
  const unit = await getCustomerUnitForLogs({ customerId, unitId })
  if (!unit) {
    return null
  }

  const now = new Date()
  const startAt = new Date(now)
  startAt.setHours(startAt.getHours() - 23, 0, 0, 0)

  const logs = await prisma.flowLog.findMany({
    where: {
      flow_unit_id: unit.id,
      message_type: "data",
      device_timestamp: { gte: startAt },
    },
    orderBy: [{ device_timestamp: "asc" }, { created_at: "asc" }],
    select: { device_timestamp: true, raw_payload: true },
  })

  const slots = Array.from({ length: 24 }, (_, index) => {
    const at = new Date(startAt)
    at.setHours(startAt.getHours() + index)
    return {
      key: at.getTime(),
      timestamp: at.toISOString(),
      hour: at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      values: [] as number[],
    }
  })

  const slotMap = new Map(slots.map((slot) => [slot.key, slot]))
  for (const log of logs) {
    const parsed = parseFlowDataFromRawPayload(log.raw_payload)
    if (parsed.flowRate == null) {
      continue
    }
    const hourStart = new Date(log.device_timestamp)
    hourStart.setMinutes(0, 0, 0)
    slotMap.get(hourStart.getTime())?.values.push(parsed.flowRate)
  }

  return {
    points: slots.map((slot) => ({
      timestamp: slot.timestamp,
      hour: slot.hour,
      averageCurrent:
        slot.values.length > 0
          ? slot.values.reduce((sum, value) => sum + value, 0) /
            slot.values.length
          : null,
    })),
    computedAt: new Date().toISOString(),
  }
}

export async function getCustomerFlowVoltageHourlyStats({
  customerId,
  unitId,
}: {
  customerId: number
  unitId: string
}) {
  const hourly = await getCustomerFlowCurrentHourlyStats({ customerId, unitId })
  if (!hourly) {
    return null
  }

  return {
    points: hourly.points.map((point) => ({
      timestamp: point.timestamp,
      hour: point.hour,
      averageVoltageLL: point.averageCurrent,
      averageVoltageLN: null,
    })),
    computedAt: hourly.computedAt,
  }
}

export async function getCustomerFlowEnergyAnalytics({
  customerId,
  unitId,
}: {
  customerId: number
  unitId: string
}) {
  const unit = await getCustomerUnitForLogs({ customerId, unitId })
  if (!unit) {
    return null
  }

  const now = new Date()
  const startAt = new Date(now.getFullYear(), now.getMonth(), 1)
  const logs = await prisma.flowLog.findMany({
    where: {
      flow_unit_id: unit.id,
      message_type: "data",
      device_timestamp: { gte: startAt },
    },
    orderBy: [{ device_timestamp: "asc" }, { created_at: "asc" }],
    select: { device_timestamp: true, raw_payload: true },
  })

  const cumulative: Array<{ timestamp: string; label: string; kwh: number }> = []
  const dailyMap = new Map<string, { min: number; max: number }>()
  let baseline: number | null = null

  for (const log of logs) {
    const parsed = parseFlowDataFromRawPayload(log.raw_payload)
    if (parsed.totalize == null) {
      continue
    }

    if (baseline == null) {
      baseline = parsed.totalize
    }

    const normalized = Math.max(parsed.totalize - baseline, 0)
    cumulative.push({
      timestamp: log.device_timestamp.toISOString(),
      label: log.device_timestamp.toLocaleString([], {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
      kwh: normalized,
    })

    const dayKey = log.device_timestamp.toISOString().slice(0, 10)
    const existing = dailyMap.get(dayKey)
    if (!existing) {
      dailyMap.set(dayKey, { min: parsed.totalize, max: parsed.totalize })
    } else {
      existing.min = Math.min(existing.min, parsed.totalize)
      existing.max = Math.max(existing.max, parsed.totalize)
    }
  }

  const dailyConsumption = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, values]) => ({
      date,
      label: date,
      consumption: Math.max(values.max - values.min, 0),
    }))

  return {
    monthlyCumulative: cumulative,
    dailyConsumption,
    monthlyAverage: [],
    hourlyConsumption: [],
    generatedAt: new Date().toISOString(),
  }
}
