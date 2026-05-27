import type {
  AlertDirection,
  AlertMeterScope,
  AlertRuleType,
  AlertSeverity,
  AlertStatus,
  Prisma,
} from "@prisma/client"

import { prisma } from "@/lib/prisma"

export type FlowAlertRuleDto = {
  id: string
  unitId: string
  type: AlertRuleType
  severity: AlertSeverity
  enabled: boolean
  meterScope: AlertMeterScope
  meterKeys: string[]
  fieldKey: string | null
  direction: AlertDirection | null
  thresholdValue: number | null
  createdAt: string
  updatedAt: string
}

export type FlowAlertInstanceDto = {
  id: string
  unitId: string
  ruleId: string
  meterKey: string | null
  fieldKey: string | null
  type: AlertRuleType
  severity: AlertSeverity
  status: AlertStatus
  title: string
  message: string
  triggerValue: number | null
  thresholdValue: number | null
  seenAt: string | null
  triggeredAt: string
  resolvedAt: string | null
  lastEmailedAt: string | null
  createdAt: string
  updatedAt: string
}

export type FlowAlertListFilters = {
  status?: AlertStatus
  severity?: AlertSeverity
  type?: AlertRuleType
  seen?: "true" | "false"
  unitId?: string
  meterKey?: string
  page?: number
  limit?: number
}

function toFlowRuleDto(row: {
  id: bigint
  unit_id: string
  type: AlertRuleType
  severity: AlertSeverity
  enabled: boolean
  meter_scope: AlertMeterScope
  meter_keys: string[]
  field_key: string | null
  direction: AlertDirection | null
  threshold_value: number | null
  created_at: Date
  updated_at: Date
}): FlowAlertRuleDto {
  return {
    id: row.id.toString(),
    unitId: row.unit_id,
    type: row.type,
    severity: row.severity,
    enabled: row.enabled,
    meterScope: row.meter_scope,
    meterKeys: row.meter_keys,
    fieldKey: row.field_key,
    direction: row.direction,
    thresholdValue: row.threshold_value,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

function toFlowInstanceDto(row: {
  id: bigint
  rule_id: bigint
  unit_id: string
  meter_key: string | null
  field_key: string | null
  type: AlertRuleType
  severity: AlertSeverity
  status: AlertStatus
  title: string
  message: string
  trigger_value: number | null
  threshold_value: number | null
  seen_at: Date | null
  triggered_at: Date
  resolved_at: Date | null
  last_emailed_at: Date | null
  created_at: Date
  updated_at: Date
}): FlowAlertInstanceDto {
  return {
    id: row.id.toString(),
    unitId: row.unit_id,
    ruleId: row.rule_id.toString(),
    meterKey: row.meter_key,
    fieldKey: row.field_key,
    type: row.type,
    severity: row.severity,
    status: row.status,
    title: row.title,
    message: row.message,
    triggerValue: row.trigger_value,
    thresholdValue: row.threshold_value,
    seenAt: row.seen_at?.toISOString() ?? null,
    triggeredAt: row.triggered_at.toISOString(),
    resolvedAt: row.resolved_at?.toISOString() ?? null,
    lastEmailedAt: row.last_emailed_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

export async function listFlowAlertRules(customerId: number) {
  const rows = await prisma.flowAlertRule.findMany({
    where: { customer_id: customerId },
    orderBy: [{ enabled: "desc" }, { created_at: "desc" }],
  })

  return rows.map(toFlowRuleDto)
}

export async function createFlowAlertRule({
  customerId,
  unitId,
  type,
  severity,
  enabled,
  meterScope,
  meterKeys,
  fieldKey,
  direction,
  thresholdValue,
}: {
  customerId: number
  unitId: string
  type: AlertRuleType
  severity: AlertSeverity
  enabled: boolean
  meterScope: AlertMeterScope
  meterKeys: string[]
  fieldKey: string | null
  direction: AlertDirection | null
  thresholdValue: number | null
}) {
  const row = await prisma.flowAlertRule.create({
    data: {
      customer_id: customerId,
      unit_id: unitId,
      type,
      severity,
      enabled,
      meter_scope: meterScope,
      meter_keys: meterKeys,
      field_key: fieldKey,
      direction,
      threshold_value: thresholdValue,
    },
  })

  return toFlowRuleDto(row)
}

export async function updateFlowAlertRule({
  customerId,
  id,
  data,
}: {
  customerId: number
  id: bigint
  data: Prisma.FlowAlertRuleUpdateInput
}) {
  const existing = await prisma.flowAlertRule.findFirst({
    where: {
      id,
      customer_id: customerId,
    },
  })

  if (!existing) {
    return null
  }

  const row = await prisma.flowAlertRule.update({
    where: { id },
    data,
  })

  return toFlowRuleDto(row)
}

export async function deleteFlowAlertRule(customerId: number, id: bigint) {
  const existing = await prisma.flowAlertRule.findFirst({
    where: {
      id,
      customer_id: customerId,
    },
    select: { id: true },
  })

  if (!existing) {
    return false
  }

  await prisma.flowAlertRule.delete({ where: { id } })
  return true
}

export async function listFlowAlertInstances(
  customerId: number,
  filters: FlowAlertListFilters
) {
  const page = Math.max(filters.page ?? 1, 1)
  const limit = Math.min(Math.max(filters.limit ?? 20, 1), 100)
  const skip = (page - 1) * limit

  const where: Prisma.FlowAlertInstanceWhereInput = {
    customer_id: customerId,
  }

  if (filters.status) {
    where.status = filters.status
  }

  if (filters.severity) {
    where.severity = filters.severity
  }

  if (filters.type) {
    where.type = filters.type
  }

  if (filters.unitId) {
    where.unit_id = filters.unitId
  }

  if (filters.meterKey) {
    where.meter_key = filters.meterKey
  }

  if (filters.seen === "true") {
    where.seen_at = { not: null }
  } else if (filters.seen === "false") {
    where.seen_at = null
  }

  const [total, rows] = await Promise.all([
    prisma.flowAlertInstance.count({ where }),
    prisma.flowAlertInstance.findMany({
      where,
      orderBy: [{ status: "asc" }, { triggered_at: "desc" }],
      skip,
      take: limit,
    }),
  ])

  return {
    page,
    limit,
    total,
    rows: rows.map(toFlowInstanceDto),
  }
}

export async function listRecentOpenUnseenFlowAlerts(
  customerId: number,
  limit = 5
) {
  const rows = await prisma.flowAlertInstance.findMany({
    where: {
      customer_id: customerId,
      status: "open",
      seen_at: null,
    },
    orderBy: [{ triggered_at: "desc" }],
    take: Math.min(Math.max(limit, 1), 30),
  })

  return rows.map(toFlowInstanceDto)
}

export async function markFlowAlertSeen(customerId: number, id: bigint) {
  const row = await prisma.flowAlertInstance.findFirst({
    where: {
      id,
      customer_id: customerId,
    },
  })

  if (!row) {
    return null
  }

  const updated = await prisma.flowAlertInstance.update({
    where: { id },
    data: {
      seen_at: row.seen_at ?? new Date(),
    },
  })

  return toFlowInstanceDto(updated)
}

export async function markAllFlowAlertsSeen(customerId: number) {
  const result = await prisma.flowAlertInstance.updateMany({
    where: {
      customer_id: customerId,
      seen_at: null,
      status: "open",
    },
    data: {
      seen_at: new Date(),
    },
  })

  return result.count
}

export async function listEnabledFlowRecipientEmails(customerId: number) {
  const rows = await prisma.flowAlertRecipient.findMany({
    where: {
      customer_id: customerId,
      enabled: true,
    },
    orderBy: [{ created_at: "asc" }],
    select: {
      email: true,
      name: true,
    },
  })

  return rows
}
