"use client"

import Image from "next/image"
import { format } from "date-fns"
import { motion } from "framer-motion"
import { CalendarIcon, FileSpreadsheet, FileText } from "lucide-react"
import { useMemo, useState } from "react"
import type { DateRange } from "react-day-picker"
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import {
  formatNumber,
  gradientCardClassName,
} from "@/components/customer/ems/helpers"
import {
  buildFlowRawReportModel,
  flowReportDateRangeLabel,
  type FlowReportExportFormat,
  type FlowReportRange,
  type FlowReportRow,
} from "@/components/customer/flow/reports/report-export"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

function reportRangeLabel({
  reportRange,
  customStartDate,
  customEndDate,
}: {
  reportRange: FlowReportRange
  customStartDate: Date | undefined
  customEndDate: Date | undefined
}) {
  if (reportRange === "24h") {
    return "Last 24 Hours"
  }
  if (reportRange === "7d") {
    return "Last 7 Days"
  }
  if (reportRange === "30d") {
    return "Last 30 Days"
  }
  if (customStartDate && customEndDate) {
    return `${format(customStartDate, "dd MMM yyyy")} - ${format(customEndDate, "dd MMM yyyy")}`
  }
  return "Custom Range"
}

export function FlowReportsPanel({
  unitDisplayName,
  effectiveMeterKey,
  availableMeters,
  onMeterChange,
  reportRange,
  onReportRangeChange,
  onExport,
  reportRows,
  customStartDate,
  customEndDate,
  onCustomStartDateChange,
  onCustomEndDateChange,
  companyName,
  companyLoginImageUrl,
  reportRowsInRangeCount,
  isReportRowsInRangeCountLoading,
}: {
  unitDisplayName: string
  effectiveMeterKey: string
  availableMeters: Array<{ meterKey: string; name: string; label: string | null }>
  onMeterChange: (nextMeterKey: string) => void
  reportRange: FlowReportRange
  onReportRangeChange: (nextRange: FlowReportRange) => void
  onExport: (format: FlowReportExportFormat) => void
  reportRows: FlowReportRow[]
  customStartDate: Date | undefined
  customEndDate: Date | undefined
  onCustomStartDateChange: (date: Date | undefined) => void
  onCustomEndDateChange: (date: Date | undefined) => void
  companyName: string
  companyLoginImageUrl: string
  reportRowsInRangeCount: number | null
  isReportRowsInRangeCountLoading: boolean
}) {
  const [exportFormat, setExportFormat] = useState<FlowReportExportFormat>("csv")
  const selectedRange: DateRange | undefined =
    customStartDate || customEndDate
      ? {
          from: customStartDate,
          to: customEndDate,
        }
      : undefined
  const rawReport = useMemo(() => buildFlowRawReportModel(reportRows), [reportRows])
  const latestTimestamp =
    rawReport.rows.length > 0
      ? new Date(rawReport.rows[rawReport.rows.length - 1]?.timestamp ?? "").toLocaleString()
      : "--"
  const rangeSummary = reportRangeLabel({
    reportRange,
    customStartDate,
    customEndDate,
  })
  const chartRows = useMemo(
    () =>
      rawReport.previewRows.map((row) => {
        const at = new Date(row.timestamp)
        return {
          periodLabel:
            reportRange === "24h"
              ? at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : at.toLocaleString([], {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                }),
          flowRate: row.flowRate,
          totalize: row.totalize,
        }
      }),
    [rawReport.previewRows, reportRange]
  )

  return (
    <div className="space-y-6">
      <article className={gradientCardClassName()}>
        <div className="rounded-[15px] bg-card p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                Flow Reports
              </p>
              <h1 className="mt-1 text-2xl font-semibold">{unitDisplayName}</h1>
              <p className="text-sm text-muted-foreground">Last updated: {latestTimestamp}</p>
            </div>
            <div className="flex items-center gap-3">
              {companyLoginImageUrl ? (
                <div className="h-14 w-28 overflow-hidden rounded-xl border border-border/70 bg-white p-2">
                  <Image
                    src={companyLoginImageUrl}
                    alt={companyName || "Company"}
                    width={112}
                    height={56}
                    className="h-full w-full object-contain"
                    unoptimized
                  />
                </div>
              ) : null}
              <div className="rounded-xl border border-border/70 bg-muted/20 px-3 py-2 text-right">
                <p className="text-xs text-muted-foreground">Company</p>
                <p className="text-sm font-semibold">{companyName || "Technode"}</p>
              </div>
            </div>
          </div>
        </div>
      </article>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid gap-4 xl:grid-cols-4"
      >
        <article className={gradientCardClassName("xl:col-span-3")}>
          <div className="space-y-5 rounded-[15px] bg-card p-4">
            <p className="text-sm font-semibold">Report Configuration</p>

            <div className="grid gap-3 lg:grid-cols-2">
              <label className="grid gap-2 text-sm">
                <span className="font-medium">Flow Device</span>
                <select
                  className="h-10 rounded-xl border border-input bg-white/90 px-3"
                  value={effectiveMeterKey}
                  onChange={(event) => onMeterChange(event.target.value)}
                >
                  {availableMeters.map((meter) => (
                    <option key={meter.meterKey} value={meter.meterKey}>
                      {meter.label ?? meter.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-2 text-sm">
                <span className="font-medium">Date Range</span>
                <select
                  value={reportRange}
                  onChange={(event) =>
                    onReportRangeChange(event.target.value as FlowReportRange)
                  }
                  className="h-10 rounded-xl border border-input bg-white/90 px-3"
                >
                  <option value="24h">Last 24 Hours</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="custom">Custom Range</option>
                </select>
              </label>
            </div>

            <div className="space-y-3 rounded-2xl border border-border/70 bg-muted/20 p-4">
              <p className="text-sm font-semibold">Quick Date Range Selection</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { key: "24h" as const, label: "Last 24 Hours" },
                  { key: "7d" as const, label: "Last 7 Days" },
                  { key: "30d" as const, label: "Last 30 Days" },
                  { key: "custom" as const, label: "Custom Range" },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onReportRangeChange(item.key)}
                    className={
                      reportRange === item.key
                        ? "h-10 rounded-xl bg-[#2b3242] text-xs font-semibold tracking-[0.12em] text-white uppercase shadow-[0_20px_30px_-20px_rgba(43,50,66,0.9)]"
                        : "h-10 rounded-xl border border-border bg-white/90 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase transition hover:bg-white"
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {reportRange === "custom" ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="flex h-10 w-full items-center justify-between rounded-xl border border-border bg-white px-3 text-sm"
                    >
                      <span>
                        {customStartDate
                          ? customEndDate
                            ? `${format(customStartDate, "dd MMM yyyy")} - ${format(customEndDate, "dd MMM yyyy")}`
                            : format(customStartDate, "dd MMM yyyy")
                          : "Pick a date range"}
                      </span>
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-auto p-0">
                    <Calendar
                      mode="range"
                      numberOfMonths={2}
                      selected={selectedRange}
                      onSelect={(range) => {
                        onCustomStartDateChange(range?.from)
                        onCustomEndDateChange(range?.to)
                        onReportRangeChange("custom")
                      }}
                    />
                  </PopoverContent>
                </Popover>
              ) : null}
            </div>

            <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/20 p-4">
              <p className="text-sm font-semibold">Export Format</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setExportFormat("csv")}
                  className={
                    exportFormat === "csv"
                      ? "flex h-11 items-center justify-center gap-2 rounded-xl bg-[#2b3242] text-xs font-semibold tracking-[0.12em] text-white uppercase shadow-[0_20px_30px_-20px_rgba(43,50,66,0.9)]"
                      : "flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-white/90 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase transition hover:bg-white"
                  }
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat("pdf")}
                  className={
                    exportFormat === "pdf"
                      ? "flex h-11 items-center justify-center gap-2 rounded-xl bg-[#2b3242] text-xs font-semibold tracking-[0.12em] text-white uppercase shadow-[0_20px_30px_-20px_rgba(43,50,66,0.9)]"
                      : "flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-white/90 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase transition hover:bg-white"
                  }
                >
                  <FileText className="h-4 w-4" />
                  PDF
                </button>
              </div>
            </div>

            <div className="h-96 rounded-2xl border border-border/70 bg-white/80 p-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.45} />
                  <XAxis dataKey="periodLabel" tick={{ fontSize: 11 }} minTickGap={16} />
                  <YAxis yAxisId="flow" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="totalize" orientation="right" tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line
                    yAxisId="flow"
                    type="monotone"
                    dataKey="flowRate"
                    name="Flow Rate"
                    stroke="#0891b2"
                    dot={false}
                    strokeWidth={2}
                  />
                  <Line
                    yAxisId="totalize"
                    type="monotone"
                    dataKey="totalize"
                    name="Totalize"
                    stroke="#0f766e"
                    dot={false}
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </article>

        <article className={gradientCardClassName()}>
          <div className="space-y-3 rounded-[15px] bg-card p-4">
            <p className="text-sm font-semibold">Current Settings</p>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3 text-sm">
              <p className="text-xs tracking-[0.12em] text-muted-foreground uppercase">Date Range</p>
              <p className="mt-1 font-semibold">{rangeSummary}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-xs tracking-[0.12em] text-muted-foreground uppercase">
                Rows in Range
              </p>
              <p className="mt-1 text-lg font-semibold">
                {isReportRowsInRangeCountLoading
                  ? "Loading..."
                  : String(reportRowsInRangeCount ?? rawReport.rows.length)}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-xs tracking-[0.12em] text-muted-foreground uppercase">
                Average Flow Rate
              </p>
              <p className="mt-1 text-lg font-semibold">
                {formatNumber(rawReport.averageFlowRate, 3)}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-xs tracking-[0.12em] text-muted-foreground uppercase">
                Peak Flow Rate
              </p>
              <p className="mt-1 text-lg font-semibold">
                {formatNumber(rawReport.peakFlowRate, 3)}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-xs tracking-[0.12em] text-muted-foreground uppercase">
                Totalize Delta
              </p>
              <p className="mt-1 text-lg font-semibold">
                {formatNumber(rawReport.totalizeDelta, 3)}
              </p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-xs tracking-[0.12em] text-muted-foreground uppercase">
                Latest Totalize
              </p>
              <p className="mt-1 text-lg font-semibold">
                {formatNumber(rawReport.latestTotalize, 3)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onExport(exportFormat)}
              className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#2b3242] text-xs font-semibold tracking-[0.12em] text-white uppercase shadow-[0_20px_30px_-20px_rgba(43,50,66,0.9)]"
            >
              {exportFormat === "csv" ? (
                <FileSpreadsheet className="h-4 w-4" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              Download Report
            </button>
            <p className="text-[11px] text-muted-foreground">
              Export range: {flowReportDateRangeLabel(rawReport.rows)}
            </p>
          </div>
        </article>
      </motion.div>

      <article className={gradientCardClassName()}>
        <div className="space-y-4 rounded-[15px] bg-card p-4">
          {rawReport.rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/70 bg-muted/10 px-4 py-8 text-center text-sm text-muted-foreground">
              No flow data is available in the currently loaded report window for this range.
            </div>
          ) : null}

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-xs tracking-[0.12em] text-muted-foreground uppercase">
                Preview Rows
              </p>
              <p className="mt-1 text-lg font-semibold">{rawReport.previewRows.length}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-xs tracking-[0.12em] text-muted-foreground uppercase">
                Selected Range
              </p>
              <p className="mt-1 text-sm font-semibold">{flowReportDateRangeLabel(rawReport.rows)}</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
              <p className="text-xs tracking-[0.12em] text-muted-foreground uppercase">
                Unit
              </p>
              <p className="mt-1 text-sm font-semibold">{unitDisplayName}</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-muted/30">
                <tr>
                  <th className="px-3 py-2 font-semibold">Timestamp</th>
                  <th className="px-3 py-2 font-semibold">Flow Rate</th>
                  <th className="px-3 py-2 font-semibold">Totalize</th>
                </tr>
              </thead>
              <tbody>
                {rawReport.previewRows.map((row) => (
                  <tr key={`${row.timestamp}-${row.totalize ?? "na"}`} className="border-t border-border/70">
                    <td className="whitespace-nowrap px-3 py-1.5 text-muted-foreground">
                      {new Date(row.timestamp).toLocaleString()}
                    </td>
                    <td className="px-3 py-1.5">{formatNumber(row.flowRate, 3)}</td>
                    <td className="px-3 py-1.5">{formatNumber(row.totalize, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-muted-foreground">
            Preview is limited to the latest 50 rows available in the current report window.
          </p>
        </div>
      </article>
    </div>
  )
}
