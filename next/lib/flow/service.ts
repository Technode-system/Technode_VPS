import { Prisma } from "@prisma/client"

import {
  evaluateFlowAlertRulesForConnectionEvent,
  evaluateFlowAlertRulesForDataEvent,
} from "@/lib/flow-alerts/engine"
import { prisma } from "@/lib/prisma"
import type {
  FlowConnectionPayload,
  FlowDataPayload,
  ParsedFlowConnectionPayload,
  ParsedFlowDataPayload,
} from "@/lib/flow/types"

function asJson(value: unknown) {
  return value as Prisma.InputJsonValue
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function isNumericDeviceId(value: string) {
  return /^[0-9]+$/.test(value)
}

function parseDeviceTimestamp(value?: string) {
  if (!value) {
    return null
  }

  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }

  if (/^\d+$/.test(trimmed)) {
    const numeric = Number(trimmed)
    if (Number.isFinite(numeric)) {
      const millis = trimmed.length >= 13 ? numeric : numeric * 1000
      const parsed = new Date(millis)
      if (!Number.isNaN(parsed.getTime())) {
        return parsed
      }
    }
  }

  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function resolvePayloadTimestamp(payload: { TS?: string; DT?: string }) {
  return parseDeviceTimestamp(payload.TS) ?? parseDeviceTimestamp(payload.DT) ?? new Date()
}

function normalizeStatus(raw: unknown) {
  if (typeof raw !== "string") {
    return null
  }

  const normalized = raw.trim().toLowerCase()
  if (normalized === "online" || normalized === "offline") {
    return normalized
  }

  return null
}

function strictLocation(raw: Record<string, unknown>) {
  if (!Object.prototype.hasOwnProperty.call(raw, "Location")) {
    return null
  }

  const value = raw.Location
  return typeof value === "string" ? value.trim() || null : null
}

function parseFiniteNumber(value: unknown) {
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

export function parseFlowTopicUnitId(topic: string) {
  const trimmed = topic.replace(/^\/+/, "")
  const [unitId] = trimmed.split("/")
  return unitId?.trim() || null
}

export function parseFlowTopicMessageType(topic: string) {
  const trimmed = topic.replace(/^\/+/, "")
  const parts = trimmed.split("/")
  return parts[1]?.trim().toLowerCase() || null
}

export function parseFlowIncomingPayload(raw: string) {
  return JSON.parse(raw) as unknown
}

export function isLikelyFlowDataPayload(raw: unknown) {
  if (!isPlainObject(raw)) {
    return false
  }

  if (!isPlainObject(raw.data)) {
    return false
  }

  const flowRate = parseFiniteNumber(raw.data["Flow Rate"])
  const totalize = parseFiniteNumber(raw.data.Totalize)
  return flowRate != null || totalize != null
}

export function parseFlowConnectionPayload(raw: unknown): ParsedFlowConnectionPayload {
  if (!isPlainObject(raw)) {
    throw new Error("Invalid flow connection payload")
  }

  const payload = raw as FlowConnectionPayload
  const id = typeof payload.ID === "string" ? payload.ID.trim() : ""
  if (!id) {
    throw new Error("Flow connection payload is missing ID")
  }
  if (!isNumericDeviceId(id)) {
    throw new Error("Flow connection payload ID must be numeric")
  }

  const state = normalizeStatus(payload.Status)
  if (!state) {
    throw new Error("Flow connection payload Status must be Online or Offline")
  }

  const typed = raw as Record<string, unknown>

  return {
    id,
    state,
    model: typeof payload.MODEL === "string" ? payload.MODEL.trim() || null : null,
    signal:
      typeof payload.Signal === "number" && Number.isFinite(payload.Signal)
        ? payload.Signal
        : null,
    location: strictLocation(typed),
    timestamp: resolvePayloadTimestamp(payload),
    raw: payload,
  }
}

export function parseFlowDataPayload(raw: unknown): ParsedFlowDataPayload {
  if (!isPlainObject(raw)) {
    throw new Error("Invalid flow data payload")
  }

  const payload = raw as FlowDataPayload
  const id = typeof payload.ID === "string" ? payload.ID.trim() : ""
  if (!id) {
    throw new Error("Flow data payload is missing ID")
  }
  if (!isNumericDeviceId(id)) {
    throw new Error("Flow data payload ID must be numeric")
  }

  if (!isPlainObject(payload.data)) {
    throw new Error("Flow data payload must include data object")
  }

  const flowRate = parseFiniteNumber(payload.data["Flow Rate"])
  const totalize = parseFiniteNumber(payload.data.Totalize)

  if (flowRate == null && totalize == null) {
    throw new Error("Flow data payload must include Flow Rate or Totalize")
  }

  const typed = raw as Record<string, unknown>

  return {
    id,
    status: normalizeStatus(payload.Status),
    signal:
      typeof payload.Signal === "number" && Number.isFinite(payload.Signal)
        ? payload.Signal
        : null,
    location: strictLocation(typed),
    flowRate,
    totalize,
    metrics: payload.data,
    timestamp: resolvePayloadTimestamp(payload),
    raw: payload,
  }
}

function flowDataToMeterPayload(payload: ParsedFlowDataPayload) {
  return {
    flow: {
      name: "Flow Meter",
      "Flow Rate": payload.flowRate,
      Totalize: payload.totalize,
    },
  }
}

export async function ingestFlowPayload({
  topic,
  payload,
}: {
  topic: string
  payload: ParsedFlowDataPayload
}) {
  const topicUnitId = parseFlowTopicUnitId(topic)
  if (topicUnitId && topicUnitId !== payload.id) {
    throw new Error(`Topic unit ${topicUnitId} does not match payload unit ${payload.id}`)
  }

  const unit = await prisma.flowUnit.upsert({
    where: { unit_id: payload.id },
    create: {
      unit_id: payload.id,
      location_label: payload.location,
      device_type: "flow-meter",
      topic_path: topic,
      last_seen_at: payload.timestamp,
      last_status: payload.status === "offline" ? "Offline" : "Online",
    },
    update: {
      location_label: payload.location,
      topic_path: topic,
      last_seen_at: payload.timestamp,
      last_status: payload.status === "offline" ? "Offline" : "Online",
      device_type: "flow-meter",
    },
    select: { id: true },
  })

  const meterPayload = flowDataToMeterPayload(payload)

  await prisma.flowLog.create({
    data: {
      flow_unit_id: unit.id,
      message_type: "data",
      status_value: payload.status,
      device_timestamp: payload.timestamp,
      raw_payload: asJson(payload.raw),
      data_payload: asJson(meterPayload),
    },
  })

  try {
    await evaluateFlowAlertRulesForDataEvent({
      unitDbId: unit.id,
      unitId: payload.id,
      metrics: payload.metrics,
      status: payload.status,
      timestamp: payload.timestamp,
    })
  } catch (error) {
    console.error("[flow:alerts] data evaluation failed", error)
  }

  return {
    unitId: payload.id,
    unitDbId: unit.id.toString(),
  }
}

export async function ingestFlowConnectionPayload({
  topic,
  payload,
}: {
  topic: string
  payload: ParsedFlowConnectionPayload
}) {
  const topicUnitId = parseFlowTopicUnitId(topic)
  if (topicUnitId && topicUnitId !== payload.id) {
    throw new Error(`Topic unit ${topicUnitId} does not match payload unit ${payload.id}`)
  }

  const unit = await prisma.flowUnit.upsert({
    where: { unit_id: payload.id },
    create: {
      unit_id: payload.id,
      location_label: payload.location,
      device_type: "flow-meter",
      topic_path: topic,
      last_seen_at: payload.timestamp,
      last_status: payload.state === "offline" ? "Offline" : "Online",
    },
    update: {
      location_label: payload.location,
      topic_path: topic,
      last_seen_at: payload.timestamp,
      last_status: payload.state === "offline" ? "Offline" : "Online",
      device_type: "flow-meter",
    },
    select: { id: true },
  })

  await prisma.flowLog.create({
    data: {
      flow_unit_id: unit.id,
      message_type: "connection",
      status_value: payload.state,
      device_timestamp: payload.timestamp,
      raw_payload: asJson(payload.raw),
      data_payload: asJson({}),
    },
  })

  try {
    await evaluateFlowAlertRulesForConnectionEvent({
      unitDbId: unit.id,
      unitId: payload.id,
      state: payload.state,
      timestamp: payload.timestamp,
    })
  } catch (error) {
    console.error("[flow:alerts] connection evaluation failed", error)
  }

  return {
    unitId: payload.id,
    state: payload.state,
  }
}
