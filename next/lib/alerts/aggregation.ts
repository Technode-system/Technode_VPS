import { parseBigIntParam } from "@/lib/alerts/http"

export type AlertSource = "ems" | "flow"

export type AlertRowWithTimestamp = {
  id: string
  triggeredAt: string
}

export type AlertRowForList = AlertRowWithTimestamp & {
  status: string
}

export function toCombinedAlertId(source: AlertSource, id: string) {
  return `${source}:${id}`
}

export function toCombinedAlertRow<T extends AlertRowWithTimestamp>(
  source: AlertSource,
  row: T
) {
  return {
    ...row,
    id: toCombinedAlertId(source, row.id),
    source,
  }
}

export function mergeRecentCombinedRows<
  E extends AlertRowWithTimestamp,
  F extends AlertRowWithTimestamp,
>({
  emsRows,
  flowRows,
  limit,
}: {
  emsRows: E[]
  flowRows: F[]
  limit: number
}) {
  return [
    ...emsRows.map((row) => toCombinedAlertRow("ems", row)),
    ...flowRows.map((row) => toCombinedAlertRow("flow", row)),
  ]
    .sort(
      (a, b) =>
        new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime()
    )
    .slice(0, limit)
}

export function mergePagedCombinedRows<
  E extends AlertRowForList,
  F extends AlertRowForList,
>({
  emsRows,
  flowRows,
}: {
  emsRows: E[]
  flowRows: F[]
}) {
  return [
    ...emsRows.map((row) => toCombinedAlertRow("ems", row)),
    ...flowRows.map((row) => toCombinedAlertRow("flow", row)),
  ].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status.localeCompare(b.status)
    }

    return new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime()
  })
}

export function parseScopedAlertId(raw: string) {
  const trimmed = raw.trim()
  if (trimmed.includes(":")) {
    const [scope, numeric] = trimmed.split(":", 2)
    if ((scope === "ems" || scope === "flow") && numeric) {
      const id = parseBigIntParam(numeric)
      return id ? { scope, id } : null
    }
    return null
  }

  const id = parseBigIntParam(trimmed)
  if (!id) {
    return null
  }

  return { scope: "ems" as const, id }
}
