"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { AlertSettingsPageClient } from "@/components/customer/alerts/alert-settings-page-client"
import type { CustomerUnitDetail } from "@/components/customer/ems/types"
import { FlowChartsPageClient } from "@/components/customer/flow/charts-page-client"
import { FlowReportsPanel } from "@/components/customer/flow/reports/flow-reports-panel"
import {
  flowReportDateRangeLabel,
  selectFlowReportRows,
  type FlowReportExportFormat,
  type FlowReportRange,
  type FlowReportRow,
} from "@/components/customer/flow/reports/report-export"
import { useUser } from "@/contexts/user-context"

type LogsApiResponse = {
  logs: CustomerUnitDetail["logs"]
  nextCursor: string | null
  hasMore: boolean
}

function toDateParam(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function mapFlowReportRows(
  logs: CustomerUnitDetail["logs"],
  meterKey: string
): FlowReportRow[] {
  return logs
    .map((log) => {
      const meter = log.meters.find((entry) => entry.meterKey === meterKey) ?? log.meters[0]
      if (!meter) {
        return null
      }

      return {
        timestamp: log.deviceTimestamp,
        flowRate: meter.metrics.find((metric) => metric.key === "Flow Rate")?.value ?? null,
        totalize: meter.metrics.find((metric) => metric.key === "Totalize")?.value ?? null,
      } satisfies FlowReportRow
    })
    .filter((row): row is FlowReportRow => row !== null)
}

export function CustomerFlowUnitTabClient({
  initialUnit,
  tab,
}: {
  initialUnit: CustomerUnitDetail
  tab: string
}) {
  const searchParams = useSearchParams()
  const { user } = useUser()
  const [unit, setUnit] = useState(initialUnit)
  const [cursor, setCursor] = useState<string | null>(null)
  const [logsRows, setLogsRows] = useState(initialUnit.logs)
  const [hasMoreLogs, setHasMoreLogs] = useState(initialUnit.logs.length >= 50)
  const [isLoadingMoreLogs, setIsLoadingMoreLogs] = useState(false)
  const [selectedMeterKey, setSelectedMeterKey] = useState(
    initialUnit.latestMeters[0]?.meterKey ?? ""
  )
  const [reportRange, setReportRange] = useState<FlowReportRange>("30d")
  const [customStartDate, setCustomStartDate] = useState<Date | undefined>(undefined)
  const [customEndDate, setCustomEndDate] = useState<Date | undefined>(undefined)
  const [reportRowsInRangeCount, setReportRowsInRangeCount] = useState<number | null>(null)
  const [isReportRowsInRangeCountLoading, setIsReportRowsInRangeCountLoading] =
    useState(false)
  const lastAppliedMeterQueryRef = useRef<string | null>(null)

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

  const availableMeters = useMemo(() => {
    const map = new Map<string, { meterKey: string; name: string; label: string | null }>()

    for (const meter of unit.latestMeters) {
      map.set(meter.meterKey, {
        meterKey: meter.meterKey,
        name: meter.name,
        label: meter.label ?? null,
      })
    }

    for (const log of unit.logs) {
      for (const meter of log.meters) {
        if (!map.has(meter.meterKey)) {
          map.set(meter.meterKey, {
            meterKey: meter.meterKey,
            name: meter.name,
            label: meter.label ?? null,
          })
        }
      }
    }

    return Array.from(map.values())
  }, [unit])

  useEffect(() => {
    const meterQuery = searchParams.get("meter")
    if (!meterQuery) {
      return
    }

    const normalizedQuery = meterQuery.trim().toLowerCase()
    if (!normalizedQuery || lastAppliedMeterQueryRef.current === normalizedQuery) {
      return
    }

    const match = availableMeters.find((meter) => {
      return (
        meter.meterKey.trim().toLowerCase() === normalizedQuery ||
        meter.name.trim().toLowerCase() === normalizedQuery
      )
    })

    if (match) {
      setSelectedMeterKey(match.meterKey)
      lastAppliedMeterQueryRef.current = normalizedQuery
    }
  }, [availableMeters, searchParams])

  useEffect(() => {
    if (!selectedMeterKey && availableMeters[0]?.meterKey) {
      setSelectedMeterKey(availableMeters[0].meterKey)
      return
    }

    if (
      selectedMeterKey &&
      !availableMeters.some((meter) => meter.meterKey === selectedMeterKey)
    ) {
      setSelectedMeterKey(availableMeters[0]?.meterKey ?? "")
    }
  }, [availableMeters, selectedMeterKey])

  const effectiveMeterKey = selectedMeterKey || availableMeters[0]?.meterKey || "flow"
  const selectedMeter =
    availableMeters.find((meter) => meter.meterKey === effectiveMeterKey) ?? null
  const reportTrendRows = useMemo(
    () => mapFlowReportRows(unit.logs, effectiveMeterKey),
    [effectiveMeterKey, unit.logs]
  )
  const reportRows = useMemo(
    () =>
      selectFlowReportRows({
        rows: reportTrendRows,
        reportRange,
        customStartDate,
        customEndDate,
      }),
    [customEndDate, customStartDate, reportRange, reportTrendRows]
  )
  const unitDisplayName = unit.displayName?.trim() || unit.unitId

  useEffect(() => {
    let cancelled = false

    async function loadReportRowsInRangeCount() {
      if (tab !== "reports") {
        setIsReportRowsInRangeCountLoading(false)
        setReportRowsInRangeCount(null)
        return
      }

      if (!effectiveMeterKey) {
        setIsReportRowsInRangeCountLoading(false)
        setReportRowsInRangeCount(0)
        return
      }

      setIsReportRowsInRangeCountLoading(true)

      const params = new URLSearchParams()
      params.set("meterKey", effectiveMeterKey)
      params.set("reportRange", reportRange)

      if (reportRange === "custom") {
        if (customStartDate) {
          params.set("startDate", toDateParam(customStartDate))
        }
        if (customEndDate) {
          params.set("endDate", toDateParam(customEndDate))
        }
      }

      try {
        const response = await fetch(
          `/api/customer/flow/${encodeURIComponent(unit.unitId)}/reports/count?${params.toString()}`,
          { cache: "no-store" }
        )

        if (!response.ok) {
          return
        }

        const data = (await response.json()) as { rowCount?: number }
        if (!cancelled) {
          setReportRowsInRangeCount(
            typeof data.rowCount === "number" && Number.isFinite(data.rowCount)
              ? Math.max(0, Math.floor(data.rowCount))
              : 0
          )
        }
      } catch {
        return
      } finally {
        if (!cancelled) {
          setIsReportRowsInRangeCountLoading(false)
        }
      }
    }

    void loadReportRowsInRangeCount()

    return () => {
      cancelled = true
    }
  }, [
    customEndDate,
    customStartDate,
    effectiveMeterKey,
    reportRange,
    tab,
    unit.unitId,
  ])

  function buildRawCsvExportUrl(dateRangeLabel: string) {
    const params = new URLSearchParams()
    params.set("meterKey", effectiveMeterKey)
    params.set("reportRange", reportRange)
    params.set("dateRangeLabel", dateRangeLabel)

    if (reportRange === "custom") {
      if (customStartDate) {
        params.set("startDate", toDateParam(customStartDate))
      }
      if (customEndDate) {
        params.set("endDate", toDateParam(customEndDate))
      }
    }

    return `/api/customer/flow/${encodeURIComponent(unit.unitId)}/reports/csv?${params.toString()}`
  }

  function buildPdfExportUrl(dateRangeLabel: string) {
    const params = new URLSearchParams()
    params.set("meterKey", effectiveMeterKey)
    params.set("reportRange", reportRange)
    params.set("dateRangeLabel", dateRangeLabel)

    if (reportRange === "custom") {
      if (customStartDate) {
        params.set("startDate", toDateParam(customStartDate))
      }
      if (customEndDate) {
        params.set("endDate", toDateParam(customEndDate))
      }
    }

    return `/api/customer/flow/${encodeURIComponent(unit.unitId)}/reports/pdf?${params.toString()}`
  }

  function exportReport(format: FlowReportExportFormat) {
    if (!effectiveMeterKey) {
      toast.error("Please select a meter before exporting")
      return
    }

    if ((reportRowsInRangeCount ?? 0) === 0 && reportRows.length === 0) {
      toast.error("No data available for export")
      return
    }

    const dateRangeLabel = flowReportDateRangeLabel(reportRows)
    const anchor = document.createElement("a")
    anchor.href =
      format === "csv" ? buildRawCsvExportUrl(dateRangeLabel) : buildPdfExportUrl(dateRangeLabel)
    anchor.rel = "noopener"
    anchor.click()
    toast.success(format === "csv" ? "Raw CSV export started" : "PDF export started")
  }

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

  if (tab === "alert-settings") {
    return <AlertSettingsPageClient deviceKind="flow" fixedUnitId={unit.unitId} />
  }

  if (tab === "charts") {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold">
            {unitDisplayName} Charts
          </h1>
          <p className="text-sm text-muted-foreground">
            Average view for all flow meters in this unit
          </p>
        </div>
        <FlowChartsPageClient
          mode="aggregate"
          unitId={unit.unitId}
          unitDisplayName={unitDisplayName}
          unitStatus={unit.status}
          unitLocationLabel={unit.locationLabel}
          latitude={unit.latitude}
          longitude={unit.longitude}
          deviceType={unit.deviceType}
          lastSeenAt={unit.lastSeenAt}
          meters={availableMeters}
        />
      </div>
    )
  }

  if (tab === "reports") {
    return (
      <FlowReportsPanel
        unitDisplayName={unitDisplayName}
        effectiveMeterKey={effectiveMeterKey}
        availableMeters={availableMeters}
        onMeterChange={setSelectedMeterKey}
        reportRange={reportRange}
        onReportRangeChange={setReportRange}
        onExport={exportReport}
        reportRows={reportRows}
        customStartDate={customStartDate}
        customEndDate={customEndDate}
        onCustomStartDateChange={setCustomStartDate}
        onCustomEndDateChange={setCustomEndDate}
        companyName={user?.companyName ?? ""}
        companyLoginImageUrl={user?.companyLoginImageUrl ?? ""}
        reportRowsInRangeCount={reportRowsInRangeCount}
        isReportRowsInRangeCountLoading={isReportRowsInRangeCountLoading}
      />
    )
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
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold">
              {unitDisplayName} Logs
            </h1>
            <p className="text-sm text-muted-foreground">
              Viewing {selectedMeter?.label ?? selectedMeter?.name ?? `Slave ${effectiveMeterKey}`}
            </p>
          </div>
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">Flow Device</span>
            <select
              value={effectiveMeterKey}
              onChange={(event) => setSelectedMeterKey(event.target.value)}
              className="h-10 rounded-xl border bg-background px-3"
            >
              {availableMeters.map((meter) => (
                <option key={meter.meterKey} value={meter.meterKey}>
                  {meter.label ?? meter.name}
                </option>
              ))}
            </select>
          </label>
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

  return null
}
