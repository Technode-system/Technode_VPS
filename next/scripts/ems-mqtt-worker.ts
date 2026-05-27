import mqtt from "mqtt"

import {
  MQTT_BROKER_URL,
  MQTT_TOPIC_PATTERNS,
} from "@/lib/ems/config"
import {
  ingestEmsConnectionPayload,
  ingestEmsPayload,
  parseConnectionPayload,
  parseDataPayload,
  parseIncomingPayload,
  parseTopicMessageType,
  parseTopicUnitId,
} from "@/lib/ems/service"
import {
  ingestFlowConnectionPayload,
  ingestFlowPayload,
  isLikelyFlowDataPayload,
  parseFlowConnectionPayload,
  parseFlowDataPayload,
} from "@/lib/flow/service"
import { prisma } from "@/lib/prisma"

const modeRaw = (process.env.MQTT_WORKER_MODE ?? "both").trim().toLowerCase()
const workerMode: "ems" | "flow" | "both" =
  modeRaw === "ems" || modeRaw === "flow" ? modeRaw : "both"

const clientId = `technode-mqtt-worker-${Math.random().toString(16).slice(2, 10)}`

const client = mqtt.connect(MQTT_BROKER_URL, {
  clientId,
  reconnectPeriod: 2000,
})

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function modeAllows(deviceType: "ems" | "flow") {
  return workerMode === "both" || workerMode === deviceType
}

async function resolveConnectionDeviceType(
  unitId: string,
  rawPayload: unknown
): Promise<"ems" | "flow" | null> {
  if (workerMode === "ems") {
    return "ems"
  }

  if (workerMode === "flow") {
    if (isPlainObject(rawPayload) && typeof rawPayload.MODEL === "string") {
      const normalizedModel = rawPayload.MODEL.trim().toLowerCase()
      if (normalizedModel.includes("flow")) {
        return "flow"
      }
    }

    const flowUnit = await prisma.flowUnit.findUnique({
      where: { unit_id: unitId },
      select: { id: true },
    })
    return flowUnit ? "flow" : null
  }

  const [flowUnit, emsUnit] = await Promise.all([
    prisma.flowUnit.findUnique({ where: { unit_id: unitId }, select: { id: true } }),
    prisma.emsUnit.findUnique({ where: { unit_id: unitId }, select: { id: true } }),
  ])

  if (flowUnit) {
    return "flow"
  }

  if (emsUnit) {
    return "ems"
  }

  return null
}

client.on("connect", () => {
  console.log(
    `[mqtt] connected to ${MQTT_BROKER_URL} as ${clientId} (mode=${workerMode})`
  )
  client.subscribe([...MQTT_TOPIC_PATTERNS], (error) => {
    if (error) {
      console.error("[mqtt] subscribe failed", error)
      return
    }

    console.log(`[mqtt] subscribed to ${MQTT_TOPIC_PATTERNS.join(", ")}`)
  })
})

client.on("message", async (topic, message) => {
  try {
    const rawPayload = parseIncomingPayload(message.toString("utf-8"))
    const messageType = parseTopicMessageType(topic)

    if (messageType === "connection") {
      const unitId = parseTopicUnitId(topic)
      if (!unitId) {
        console.warn(`[mqtt] ignored connection topic without unit id: ${topic}`)
        return
      }

      const targetType = await resolveConnectionDeviceType(unitId, rawPayload)
      if (!targetType) {
        console.warn(
          `[mqtt] skipped connection for unknown unit in both mode: ${unitId}`
        )
        return
      }

      if (targetType === "flow" && modeAllows("flow")) {
        const payload = parseFlowConnectionPayload(rawPayload)
        const result = await ingestFlowConnectionPayload({ topic, payload })
        console.log(`[flow:mqtt] status ${result.unitId} -> ${result.state}`)
        return
      }

      if (modeAllows("ems")) {
        const payload = parseConnectionPayload(rawPayload)
        const result = await ingestEmsConnectionPayload({ topic, payload })
        console.log(`[ems:mqtt] status ${result.unitId} -> ${result.state}`)
        return
      }

      console.warn(`[mqtt] connection topic ignored due to mode: ${topic}`)
      return
    }

    if (messageType === "data") {
      const isFlowPayload = isLikelyFlowDataPayload(rawPayload)

      if (isFlowPayload && modeAllows("flow")) {
        const payload = parseFlowDataPayload(rawPayload)
        const result = await ingestFlowPayload({ topic, payload })
        console.log(`[flow:mqtt] stored ${result.unitId}`)
        return
      }

      if (modeAllows("ems")) {
        const payload = parseDataPayload(rawPayload)
        const result = await ingestEmsPayload({ topic, payload })
        console.log(
          `[ems:mqtt] stored ${result.unitId} with ${result.meterCount} meters`
        )
        return
      }

      console.warn(`[mqtt] data topic ignored due to mode: ${topic}`)
      return
    }

    console.warn(`[mqtt] ignored topic ${topic}`)
  } catch (error) {
    console.error("[mqtt] failed to process message", error)
  }
})

client.on("error", (error) => {
  console.error("[mqtt] client error", error)
})

client.on("reconnect", () => {
  console.log("[mqtt] reconnecting")
})
