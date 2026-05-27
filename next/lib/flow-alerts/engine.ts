import type { AlertDirection, AlertMeterScope, Prisma } from "@prisma/client"

import {
  FLOW_ALERT_EMAIL_RESEND_COOLDOWN_MS,
  formatFlowRuleType,
  formatFlowSeverity,
} from "@/lib/flow-alerts/types"
import { listEnabledFlowRecipientEmails } from "@/lib/flow-alerts/store"
import { sendSmtpMail } from "@/lib/alerts/smtp"
import { prisma } from "@/lib/prisma"

type FlowMetrics = {
  "Flow Rate"?: number | null
  "Totalize"?: number | null
  [key: string]: unknown
}

function asJson(value: unknown) {
  return value as Prisma.InputJsonValue
}

function normalized(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase()
}

function metricValueFromMetrics(metrics: FlowMetrics, fieldKey: string) {
  const exact = metrics[fieldKey]
  if (typeof exact === "number" && Number.isFinite(exact)) {
    return exact
  }

  if (typeof exact === "string") {
    const parsed = Number.parseFloat(exact)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }

  const wanted = normalized(fieldKey)
  for (const [key, value] of Object.entries(metrics)) {
    if (normalized(key) !== wanted) {
      continue
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      return value
    }

    if (typeof value === "string") {
      const parsed = Number.parseFloat(value)
      if (Number.isFinite(parsed)) {
        return parsed
      }
    }
  }

  return null
}

function matchesDirection(value: number, direction: AlertDirection, threshold: number) {
  if (direction === "above") {
    return value > threshold
  }

  return value < threshold
}

function resolveMeterKeys(
  meterScope: AlertMeterScope,
  meterKeys: string[],
  availableMeterKeys: string[]
) {
  if (meterScope === "all") {
    return availableMeterKeys
  }

  const selected = new Set(
    meterKeys.map((key) => key.trim()).filter((key) => Boolean(key))
  )

  return availableMeterKeys.filter((key) => selected.has(key))
}

function buildMetricAlertText({
  unitId,
  meterKey,
  fieldKey,
  direction,
  threshold,
  value,
  severity,
}: {
  unitId: string
  meterKey: string
  fieldKey: string
  direction: AlertDirection
  threshold: number
  value: number
  severity: "critical" | "warning" | "info"
}) {
  const severityLabel = formatFlowSeverity(severity)
  const descriptor = direction === "above" ? "High" : "Low"
  const title = `${severityLabel} ${fieldKey} ${descriptor}`
  const message = `Unit ${unitId}, meter ${meterKey}: ${fieldKey} is ${value.toFixed(3)} (${direction} ${threshold.toFixed(3)})`

  return { title, message }
}

function buildOfflineAlertText({
  unitId,
  severity,
}: {
  unitId: string
  severity: "critical" | "warning" | "info"
}) {
  const severityLabel = formatFlowSeverity(severity)
  return {
    title: `${severityLabel} Device Offline`,
    message: `Unit ${unitId} reported Offline state.`,
  }
}

async function sendEmailsForFlowAlertInstance(instanceId: bigint) {
  const instance = await prisma.flowAlertInstance.findUnique({
    where: { id: instanceId },
    include: {
      rule: true,
      customer: {
        select: {
          customer_id: true,
          company: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  })

  if (!instance) {
    return
  }

  const recipients = await listEnabledFlowRecipientEmails(instance.customer_id)
  if (recipients.length === 0) {
    return
  }

  const severity = formatFlowSeverity(instance.severity)
  const type = formatFlowRuleType(instance.type)
  const subject = `[${severity}] ${type} - Unit ${instance.unit_id}`
  const text = [
    `Company: ${instance.customer.company.name}`,
    `Unit: ${instance.unit_id}`,
    `Type: ${type}`,
    `Severity: ${severity}`,
    `Message: ${instance.message}`,
    `Triggered At: ${instance.triggered_at.toISOString()}`,
  ].join("\n")

  for (const recipient of recipients) {
    try {
      await sendSmtpMail({
        to: recipient.email,
        subject,
        text,
      })

      await prisma.flowAlertEmailLog.create({
        data: {
          alert_instance_id: instance.id,
          recipient_email: recipient.email,
          status: "sent",
        },
      })
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "SMTP send failed"

      await prisma.flowAlertEmailLog.create({
        data: {
          alert_instance_id: instance.id,
          recipient_email: recipient.email,
          status: "failed",
          error_message: errorMessage.slice(0, 500),
        },
      })
    }
  }

  await prisma.flowAlertInstance.update({
    where: { id: instance.id },
    data: {
      last_emailed_at: new Date(),
    },
  })
}

async function maybeSendFlowAlertEmail(instanceId: bigint) {
  const instance = await prisma.flowAlertInstance.findUnique({
    where: { id: instanceId },
    select: {
      id: true,
      last_emailed_at: true,
      status: true,
    },
  })

  if (!instance || instance.status !== "open") {
    return
  }

  const now = Date.now()
  const lastSent = instance.last_emailed_at?.getTime() ?? 0
  const canSend =
    !instance.last_emailed_at || now - lastSent >= FLOW_ALERT_EMAIL_RESEND_COOLDOWN_MS

  if (!canSend) {
    return
  }

  await sendEmailsForFlowAlertInstance(instance.id)
}

async function openOrUpdateMetricFlowAlert({
  customerId,
  ruleId,
  unitId,
  meterKey,
  fieldKey,
  triggerValue,
  thresholdValue,
  severity,
  direction,
  timestamp,
}: {
  customerId: number
  ruleId: bigint
  unitId: string
  meterKey: string
  fieldKey: string
  triggerValue: number
  thresholdValue: number
  severity: "critical" | "warning" | "info"
  direction: AlertDirection
  timestamp: Date
}) {
  const text = buildMetricAlertText({
    unitId,
    meterKey,
    fieldKey,
    direction,
    threshold: thresholdValue,
    value: triggerValue,
    severity,
  })

  const existing = await prisma.flowAlertInstance.findFirst({
    where: {
      rule_id: ruleId,
      unit_id: unitId,
      meter_key: meterKey,
      field_key: fieldKey,
      status: "open",
    },
    select: {
      id: true,
    },
  })

  if (!existing) {
    const created = await prisma.flowAlertInstance.create({
      data: {
        customer_id: customerId,
        rule_id: ruleId,
        unit_id: unitId,
        meter_key: meterKey,
        field_key: fieldKey,
        type: "metric",
        severity,
        status: "open",
        title: text.title,
        message: text.message,
        context_json: asJson({
          unitId,
          meterKey,
          fieldKey,
          direction,
        }),
        trigger_value: triggerValue,
        threshold_value: thresholdValue,
        triggered_at: timestamp,
      },
      select: { id: true },
    })

    await maybeSendFlowAlertEmail(created.id)
    return
  }

  await prisma.flowAlertInstance.update({
    where: { id: existing.id },
    data: {
      title: text.title,
      message: text.message,
      context_json: asJson({
        unitId,
        meterKey,
        fieldKey,
        direction,
      }),
      trigger_value: triggerValue,
      threshold_value: thresholdValue,
    },
  })

  await maybeSendFlowAlertEmail(existing.id)
}

async function closeMetricFlowAlert({
  ruleId,
  unitId,
  meterKey,
  fieldKey,
  timestamp,
}: {
  ruleId: bigint
  unitId: string
  meterKey: string
  fieldKey: string
  timestamp: Date
}) {
  await prisma.flowAlertInstance.updateMany({
    where: {
      rule_id: ruleId,
      unit_id: unitId,
      meter_key: meterKey,
      field_key: fieldKey,
      status: "open",
    },
    data: {
      status: "closed",
      resolved_at: timestamp,
    },
  })
}

export async function evaluateMetricFlowAlertsForPayload({
  customerId,
  unitId,
  metrics,
  timestamp,
}: {
  customerId: number
  unitId: string
  metrics: FlowMetrics
  timestamp: Date
}) {
  const rules = await prisma.flowAlertRule.findMany({
    where: {
      customer_id: customerId,
      unit_id: unitId,
      type: "metric",
      enabled: true,
    },
  })

  const meterPayloads: Record<string, FlowMetrics> = { flow: metrics }
  const availableMeterKeys = Object.keys(meterPayloads)

  for (const rule of rules) {
    const fieldKey = rule.field_key
    const direction = rule.direction
    const threshold = rule.threshold_value

    if (!fieldKey || !direction || threshold == null) {
      continue
    }

    const candidateMeterKeys = resolveMeterKeys(
      rule.meter_scope,
      rule.meter_keys,
      availableMeterKeys
    )

    for (const meterKey of candidateMeterKeys) {
      const payload = meterPayloads[meterKey]
      if (!payload) {
        await closeMetricFlowAlert({
          ruleId: rule.id,
          unitId,
          meterKey,
          fieldKey,
          timestamp,
        })
        continue
      }

      const value = metricValueFromMetrics(payload, fieldKey)
      if (value == null) {
        await closeMetricFlowAlert({
          ruleId: rule.id,
          unitId,
          meterKey,
          fieldKey,
          timestamp,
        })
        continue
      }

      if (!matchesDirection(value, direction, threshold)) {
        await closeMetricFlowAlert({
          ruleId: rule.id,
          unitId,
          meterKey,
          fieldKey,
          timestamp,
        })
        continue
      }

      await openOrUpdateMetricFlowAlert({
        customerId,
        ruleId: rule.id,
        unitId,
        meterKey,
        fieldKey,
        triggerValue: value,
        thresholdValue: threshold,
        severity: rule.severity,
        direction,
        timestamp,
      })
    }
  }
}

async function openOrUpdateOfflineFlowAlert({
  customerId,
  ruleId,
  unitId,
  severity,
  timestamp,
}: {
  customerId: number
  ruleId: bigint
  unitId: string
  severity: "critical" | "warning" | "info"
  timestamp: Date
}) {
  const text = buildOfflineAlertText({ unitId, severity })

  const existing = await prisma.flowAlertInstance.findFirst({
    where: {
      rule_id: ruleId,
      unit_id: unitId,
      type: "offline",
      status: "open",
    },
    select: { id: true },
  })

  if (!existing) {
    const created = await prisma.flowAlertInstance.create({
      data: {
        customer_id: customerId,
        rule_id: ruleId,
        unit_id: unitId,
        meter_key: null,
        field_key: null,
        type: "offline",
        severity,
        status: "open",
        title: text.title,
        message: text.message,
        context_json: asJson({ unitId, reason: "offline" }),
        trigger_value: null,
        threshold_value: null,
        triggered_at: timestamp,
      },
      select: { id: true },
    })

    await maybeSendFlowAlertEmail(created.id)
    return
  }

  await prisma.flowAlertInstance.update({
    where: { id: existing.id },
    data: {
      title: text.title,
      message: text.message,
      context_json: asJson({ unitId, reason: "offline" }),
    },
  })

  await maybeSendFlowAlertEmail(existing.id)
}

async function closeOfflineFlowAlert({
  ruleId,
  unitId,
  timestamp,
}: {
  ruleId: bigint
  unitId: string
  timestamp: Date
}) {
  await prisma.flowAlertInstance.updateMany({
    where: {
      rule_id: ruleId,
      unit_id: unitId,
      type: "offline",
      status: "open",
    },
    data: {
      status: "closed",
      resolved_at: timestamp,
    },
  })
}

export async function evaluateOfflineFlowAlertsForUnit({
  customerId,
  unitId,
  isOffline,
  timestamp,
}: {
  customerId: number
  unitId: string
  isOffline: boolean
  timestamp: Date
}) {
  const rules = await prisma.flowAlertRule.findMany({
    where: {
      customer_id: customerId,
      unit_id: unitId,
      type: "offline",
      enabled: true,
    },
  })

  for (const rule of rules) {
    if (isOffline) {
      await openOrUpdateOfflineFlowAlert({
        customerId,
        ruleId: rule.id,
        unitId,
        severity: rule.severity,
        timestamp,
      })
      continue
    }

    await closeOfflineFlowAlert({
      ruleId: rule.id,
      unitId,
      timestamp,
    })
  }
}

export async function evaluateFlowAlertRulesForDataEvent({
  unitDbId,
  unitId,
  metrics,
  status,
  timestamp,
}: {
  unitDbId: bigint
  unitId: string
  metrics: FlowMetrics
  status: "online" | "offline" | null
  timestamp: Date
}) {
  const unit = await prisma.flowUnit.findUnique({
    where: { id: unitDbId },
    select: { customer_id: true },
  })

  if (!unit?.customer_id) {
    return
  }

  await evaluateMetricFlowAlertsForPayload({
    customerId: unit.customer_id,
    unitId,
    metrics,
    timestamp,
  })

  const isOffline = status === "offline"
  await evaluateOfflineFlowAlertsForUnit({
    customerId: unit.customer_id,
    unitId,
    isOffline,
    timestamp,
  })
}

export async function evaluateFlowAlertRulesForConnectionEvent({
  unitDbId,
  unitId,
  state,
  timestamp,
}: {
  unitDbId: bigint
  unitId: string
  state: "online" | "offline"
  timestamp: Date
}) {
  const unit = await prisma.flowUnit.findUnique({
    where: { id: unitDbId },
    select: { customer_id: true },
  })

  if (!unit?.customer_id) {
    return
  }

  await evaluateOfflineFlowAlertsForUnit({
    customerId: unit.customer_id,
    unitId,
    isOffline: state === "offline",
    timestamp,
  })
}
