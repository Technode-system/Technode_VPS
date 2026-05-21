export type FlowMeterMetrics = {
  name?: string
  "Flow Rate"?: number | null
  "Totalize"?: number | null
  [key: string]: unknown
}

export type FlowMetersPayload = Record<string, FlowMeterMetrics>

export type FlowDataPayload = {
  ID?: string
  MODEL?: string
  Status?: string
  Signal?: number
  Location?: string
  data?: FlowMeterMetrics | FlowMetersPayload
  TS?: string
  DT?: string
}

export type FlowConnectionPayload = {
  ID?: string
  MODEL?: string
  Status?: string
  Signal?: number
  Location?: string
  TS?: string
  DT?: string
}

export type ParsedFlowConnectionPayload = {
  id: string
  state: "online" | "offline"
  model: string | null
  signal: number | null
  location: string | null
  timestamp: Date
  raw: FlowConnectionPayload
}

export type ParsedFlowDataPayload = {
  id: string
  status: "online" | "offline" | null
  signal: number | null
  location: string | null
  meters: FlowMetersPayload
  timestamp: Date
  raw: FlowDataPayload
}
