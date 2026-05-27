"use client"

import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"

import { AlertSettingsPageClient } from "@/components/customer/alerts/alert-settings-page-client"
import type { CustomerUnitDetail } from "@/components/customer/ems/types"
import { FlowChartsPageClient } from "@/components/customer/flow/charts-page-client"

type LogsApiResponse = {
  logs: CustomerUnitDetail["logs"]
  nextCursor: string | null
  hasMore: boolean
}

export function CustomerFlowUnitTabClient({
  initialUnit,
  tab,
}: {
  initialUnit: CustomerUnitDetail
  tab: string
}) {
  const searchParams = useSearchParams()
  const [unit, setUnit] = useState(initialUnit)
  const [cursor, setCursor] = useState<string | null>(null)
  const [logsRows, setLogsRows] = useState(initialUnit.logs)
  const [hasMoreLogs, setHasMoreLogs] = useState(initialUnit.logs.length >= 50)
  const [isLoadingMoreLogs, setIsLoadingMoreLogs] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function refresh() {
      const response = await fetch(`/api/customer/flow/${encodeURIComponent(initialUnit.unitId)}`, {
        cache: "no-store",
      })

      if (!response.ok || cancelled) {
        return
      }

      const data = (await response.json()) as { unit?: CustomerUnitDetail }
      if (!cancelled && data.unit) {
        setUnit(data.unit)
        setLogsRows(data.unit.logs)
        setCursor(null)
      }
    }

    void refresh()
    const interval = window.setInterval(() => {
      void refresh()
    }, 30_000)

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [initialUnit.unitId])

  const effectiveMeterKey = useMemo(() => {
    return (
      searchParams.get("meter")?.trim() ||
      unit.latestMeters[0]?.meterKey ||
      "flow"
    )
  }, [searchParams, unit.latestMeters])

  async function loadMoreLogs() {
    if (isLoadingMoreLogs || !hasMoreLogs) {
      return
    }

    setIsLoadingMoreLogs(true)
    try {
      const params = new URLSearchParams({ limit: "50" })
      if (cursor) {
        params.set("cursor", cursor)
      }

      const response = await fetch(
        `/api/customer/flow/${encodeURIComponent(initialUnit.unitId)}/logs?${params.toString()}`,
        { cache: "no-store" }
      )
      if (!response.ok) {
        return
      }

      const data = (await response.json()) as LogsApiResponse
      setLogsRows((current) => [...current, ...(data.logs ?? [])])
      setCursor(data.nextCursor)
      setHasMoreLogs(data.hasMore)
    } finally {
      setIsLoadingMoreLogs(false)
    }
  }

  const reportParams = new URLSearchParams({
    meterKey: effectiveMeterKey,
    reportRange: "7d",
  })
  const csvHref = `/api/customer/flow/${encodeURIComponent(unit.unitId)}/reports/csv?${reportParams.toString()}`
  const pdfHref = `/api/customer/flow/${encodeURIComponent(unit.unitId)}/reports/pdf?${reportParams.toString()}`

  if (tab === "alert-settings") {
    return <AlertSettingsPageClient deviceKind="flow" fixedUnitId={unit.unitId} />
  }

  if (tab === "charts") {
    return <FlowChartsPageClient unitId={unit.unitId} unitDisplayName={unit.displayName?.trim() || unit.unitId} />
  }

  if (tab === "logs") {
    const selectedRows = logsRows
      .map((row) => {
        const meter =
          row.meters.find((entry) => entry.meterKey === effectiveMeterKey) ??
          row.meters[0]
        if (!meter) {
          return null
        }

        const flowRate =
          meter.metrics.find((metric) => metric.key === "Flow Rate")?.value ??
          null
        const totalize =
          meter.metrics.find((metric) => metric.key === "Totalize")?.value ??
          null

        return {
          id: row.id,
          deviceTimestamp: row.deviceTimestamp,
          flowRate,
          totalize,
        }
      })
      .filter((row): row is NonNullable<typeof row> => row !== null)

    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">
          {unit.displayName?.trim() || unit.unitId} Logs
        </h1>
        <div className="overflow-x-auto rounded border bg-card">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-4 py-2">Timestamp</th>
                <th className="px-4 py-2">Flow Rate</th>
                <th className="px-4 py-2">Totalize</th>
              </tr>
            </thead>
            <tbody>
              {selectedRows.map((row) => (
                <tr key={row.id} className="border-b border-border/60">
                  <td className="px-4 py-2">
                    {new Date(row.deviceTimestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-2">
                    {row.flowRate == null ? "-" : row.flowRate.toFixed(3)}
                  </td>
                  <td className="px-4 py-2">
                    {row.totalize == null ? "-" : row.totalize.toFixed(3)}
                  </td>
                </tr>
              ))}
              {selectedRows.length === 0 ? (
                <tr>
                  <td
                    className="px-4 py-5 text-muted-foreground"
                    colSpan={3}
                  >
                    No logs available.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            className="rounded border px-3 py-2 text-sm disabled:opacity-50"
            disabled={!hasMoreLogs || isLoadingMoreLogs}
            onClick={() => {
              void loadMoreLogs()
            }}
          >
            {isLoadingMoreLogs ? "Loading..." : hasMoreLogs ? "Load more" : "No more logs"}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{unit.displayName?.trim() || unit.unitId} Reports</h1>
      <p className="text-sm text-muted-foreground">
        Export Flow Rate and Totalize rows for the selected meter key.
      </p>
      <div className="flex items-center gap-3">
        <a href={csvHref} className="rounded border px-3 py-2 text-sm hover:bg-muted/30">
          Download CSV
        </a>
        <a href={pdfHref} className="rounded border px-3 py-2 text-sm hover:bg-muted/30">
          Download PDF
        </a>
      </div>
      <div className="overflow-x-auto rounded border bg-card">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="px-4 py-2">Timestamp</th>
              <th className="px-4 py-2">Flow Rate</th>
              <th className="px-4 py-2">Totalize</th>
            </tr>
          </thead>
          <tbody>
            {logsRows.slice(0, 20).map((row) => {
              const meter = row.meters.find((entry) => entry.meterKey === effectiveMeterKey) ?? row.meters[0]
              const flowRate = meter?.metrics.find((metric) => metric.key === "Flow Rate")?.value ?? null
              const totalize = meter?.metrics.find((metric) => metric.key === "Totalize")?.value ?? null

              return (
                <tr key={row.id} className="border-b border-border/60">
                  <td className="px-4 py-2">{new Date(row.deviceTimestamp).toLocaleString()}</td>
                  <td className="px-4 py-2">{flowRate == null ? "-" : flowRate.toFixed(3)}</td>
                  <td className="px-4 py-2">{totalize == null ? "-" : totalize.toFixed(3)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
