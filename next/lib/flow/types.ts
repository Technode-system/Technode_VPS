export type FlowDataMetrics = {
  "Flow Rate"?: number
  "Totalize"?: number
  [key: string]: unknown
}

export type FlowDataPayload = {
  ID?: string
  MODEL?: string
  Status?: string
  Signal?: number
  Location?: string
  data?: FlowDataMetrics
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
  flowRate: number | null
  totalize: number | null
  metrics: FlowDataMetrics
  timestamp: Date
  raw: FlowDataPayload
}
