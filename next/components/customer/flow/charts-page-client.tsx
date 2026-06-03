"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import {
  ArrowUpRight,
  ChevronRight,
  Gauge,
  MapPin,
  ShieldAlert,
  Waves,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { CustomerDashboardMap } from "@/components/customer/dashboard/customer-dashboard-map"
import { getCustomerFlowMeterHref } from "@/lib/customer/device-navigation"
import { cn } from "@/lib/utils"

type DashboardData = {
  daily: Array<{ date: string; consumption: number }>
  weekConsumption: number
  todayConsumption: number
  periodConsumption?: number
  currentBucketConsumption?: number
  range?: "24h" | "7d" | "30d"
}

type MeterOption = {
  meterKey: string
  name: string
  label: string | null
}

type AlertRow = {
  id: string
  title: string
  severity: "critical" | "warning" | "info"
  status: "open" | "closed"
  unitId: string
  triggeredAt: string
}

const tabs = ["TOTAL", "ANALYTICS", "DEVICES", "ALARMS"] as const

type TabKey = (typeof tabs)[number]
type FlowChartsMode = "aggregate" | "meter"

function titleForMeter(meter: MeterOption | null) {
  return meter?.label ?? meter?.name ?? "Flow Meter"
}

function statusLabel(
  mode: FlowChartsMode,
  selectedMeterKey: string | null,
  meterKey: string
) {
  if (mode === "meter" && selectedMeterKey === meterKey) {
    return "Selected"
  }

  return "Available"
}

function chartsTabButtonClasses(isActive: boolean) {
  return cn(
    "relative flex min-h-[50px] items-center justify-center rounded-sm border px-3 py-3 text-xs font-medium tracking-[0.08em] uppercase transition-colors",
    isActive
      ? "border-slate-300 bg-white text-slate-900 shadow-[inset_0_-2px_0_0_rgba(15,23,42,0.12)]"
      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
  )
}

export function FlowChartsPageClient({
  mode,
  unitId,
  unitDisplayName,
  unitStatus,
  unitLocationLabel,
  latitude,
  longitude,
  deviceType,
  lastSeenAt,
  meterKey = null,
  meters,
}: {
  mode: FlowChartsMode
  unitId: string
  unitDisplayName: string
  unitStatus: string
  unitLocationLabel: string | null
  latitude: number | null
  longitude: number | null
  deviceType: string | null
  lastSeenAt: string | null
  meterKey?: string | null
  meters: MeterOption[]
}) {
  const [activeTab, setActiveTab] = useState<TabKey>("TOTAL")
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [alerts, setAlerts] = useState<AlertRow[]>([])
  const selectedRange = "7d" as const

  useEffect(() => {
    let cancelled = false

    async function load() {
      const dashboardParams = new URLSearchParams({ range: selectedRange })
      if (meterKey) {
        dashboardParams.set("meterKey", meterKey)
      }

      const [dashboardResponse, alertsResponse] = await Promise.all([
        fetch(
          `/api/customer/flow/${encodeURIComponent(unitId)}/dashboard?${dashboardParams.toString()}`,
          { cache: "no-store" }
        ),
        fetch("/api/customer/alerts?status=open&limit=20", {
          cache: "no-store",
        }),
      ])

      if (!cancelled && dashboardResponse.ok) {
        const data = (await dashboardResponse.json()) as {
          data?: DashboardData
        }
        setDashboard(data.data ?? null)
      }

      if (!cancelled && alertsResponse.ok) {
        const data = (await alertsResponse.json()) as {
          rows?: AlertRow[]
        }
        setAlerts(data.rows ?? [])
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [meterKey, selectedRange, unitId])

  const selectedMeter =
    meters.find((meter) => meter.meterKey === meterKey) ?? null
  const unitAlerts = useMemo(
    () => alerts.filter((alert) => alert.unitId === unitId),
    [alerts, unitId]
  )

  const chartRows = useMemo(() => {
    return (dashboard?.daily ?? []).map((row) => ({
      label: new Date(row.date).toLocaleDateString([], {
        month: "short",
        day: "2-digit",
      }),
      consumption: row.consumption,
    }))
  }, [dashboard?.daily])

  const mapDevices = useMemo(
    () => [
      {
        id: unitId,
        unitId,
        displayName: unitDisplayName,
        latitude,
        longitude,
        deviceType,
        lastSeenAt,
        status: unitStatus,
        locationLabel: unitLocationLabel,
      },
    ],
    [
      deviceType,
      lastSeenAt,
      latitude,
      longitude,
      unitDisplayName,
      unitId,
      unitLocationLabel,
      unitStatus,
    ]
  )

  const consumptionCards = {
    current:
      dashboard?.currentBucketConsumption ?? dashboard?.todayConsumption ?? 0,
    period: dashboard?.periodConsumption ?? dashboard?.weekConsumption ?? 0,
  }

  const meterTitle = titleForMeter(selectedMeter)
  const statusText = selectedMeter
    ? `${meterTitle} / ${selectedMeter.meterKey}`
    : unitStatus
  const hasMapDetails = latitude != null && longitude != null

  function renderMeterTable() {
    return (
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-2">Label</th>
            <th className="py-2">Device Key</th>
            <th className="py-2">Address</th>
            <th className="py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {meters.map((meter) => (
            <tr key={meter.meterKey} className="border-b border-border/60">
              <td className="py-2">
                <Link
                  href={getCustomerFlowMeterHref(unitId, meter.meterKey)}
                  className="font-medium text-primary hover:underline"
                >
                  {meter.label ?? meter.name}
                </Link>
              </td>
              <td className="py-2">{meter.meterKey}</td>
              <td className="py-2">Unit {unitId}</td>
              <td className="py-2">
                {statusLabel(mode, meterKey, meter.meterKey)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  function renderDeviceRoster() {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2">
              <p className="font-mono text-[11px] tracking-[0.28em] text-muted-foreground uppercase">
                Field Network
              </p>
              <h3 className="text-2xl font-semibold text-foreground">
                Water meters on this unit
              </h3>
              <p className="max-w-2xl text-sm text-muted-foreground">
                Tap any meter row to open its dedicated dashboard. The aggregate
                charts stay at unit level; this roster is the fastest way to
                inspect one line.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              <div className="rounded-2xl border bg-muted/30 px-3 py-3">
                <p className="font-mono text-[10px] tracking-[0.24em] text-muted-foreground uppercase">
                  Total
                </p>
                <p className="mt-2 text-xl font-semibold text-foreground">
                  {meters.length}
                </p>
              </div>
              <div className="rounded-2xl border bg-muted/30 px-3 py-3">
                <p className="font-mono text-[10px] tracking-[0.24em] text-muted-foreground uppercase">
                  Unit
                </p>
                <p className="mt-2 truncate font-semibold text-foreground">
                  {unitId}
                </p>
              </div>
              <div className="col-span-2 rounded-2xl border bg-muted/30 px-3 py-3 sm:col-span-1">
                <p className="font-mono text-[10px] tracking-[0.24em] text-muted-foreground uppercase">
                  Mode
                </p>
                <p className="mt-2 font-semibold text-foreground">
                  {mode === "meter" ? "Single meter" : "Aggregate"}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-3">
          {meters.map((meter, index) => {
            const meterHref = getCustomerFlowMeterHref(unitId, meter.meterKey)
            const meterStatus = statusLabel(mode, meterKey, meter.meterKey)
            const isSelected = meterStatus === "Selected"

            return (
              <Link
                key={meter.meterKey}
                href={meterHref}
                className="group block rounded-2xl border bg-background p-4 shadow-sm transition hover:border-cyan-200 hover:bg-muted/10 focus-visible:ring-2 focus-visible:ring-cyan-500/60 focus-visible:outline-none"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border bg-muted/40 text-cyan-700">
                      <Waves className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
                          Meter {String(index + 1).padStart(2, "0")}
                        </span>
                        <span
                          className={`inline-flex min-h-[28px] items-center rounded-full border px-2.5 py-1 text-xs font-medium ${
                            isSelected
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                              : "border-sky-200 bg-sky-50 text-sky-700"
                          }`}
                        >
                          {meterStatus}
                        </span>
                      </div>
                      <h4 className="mt-2 truncate text-lg font-semibold text-foreground">
                        {meter.label ?? meter.name}
                      </h4>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Dedicated meter dashboard with consumption, alarms, and
                        location.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-3 lg:min-w-[420px]">
                    <div className="rounded-2xl border bg-muted/20 px-3 py-3">
                      <p className="font-mono text-[10px] tracking-[0.24em] text-muted-foreground uppercase">
                        Device Key
                      </p>
                      <p className="mt-2 text-base font-semibold text-foreground">
                        {meter.meterKey}
                      </p>
                    </div>
                    <div className="rounded-2xl border bg-muted/20 px-3 py-3">
                      <p className="font-mono text-[10px] tracking-[0.24em] text-muted-foreground uppercase">
                        Address
                      </p>
                      <p className="mt-2 truncate text-sm font-medium text-foreground">
                        Unit {unitId}
                      </p>
                    </div>
                    <div className="flex min-h-[76px] items-center justify-between rounded-2xl border bg-muted/20 px-3 py-3">
                      <div>
                        <p className="font-mono text-[10px] tracking-[0.24em] text-muted-foreground uppercase">
                          Open
                        </p>
                        <p className="mt-2 text-sm font-medium text-foreground">
                          Meter view
                        </p>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-full border bg-background text-cyan-700 transition group-hover:translate-x-0.5">
                        <ChevronRight className="h-4 w-4" />
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    )
  }

  function renderAlarmsTable() {
    if (unitAlerts.length === 0) {
      return (
        <div className="flex h-[180px] items-center justify-center text-2xl text-muted-foreground">
          No alarms found
        </div>
      )
    }

    return (
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-2">Created time</th>
            <th className="py-2">Originator</th>
            <th className="py-2">Type</th>
            <th className="py-2">Severity</th>
            <th className="py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {unitAlerts.map((alert) => (
            <tr key={alert.id} className="border-b border-border/60">
              <td className="py-2">
                {new Date(alert.triggeredAt).toLocaleString()}
              </td>
              <td className="py-2">{meterKey ?? alert.unitId}</td>
              <td className="py-2">{alert.title}</td>
              <td className="py-2">{alert.severity}</td>
              <td className="py-2">{alert.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={chartsTabButtonClasses(activeTab === tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === "TOTAL" ? (
        <div className="grid gap-3 xl:grid-cols-[1.1fr_1.2fr]">
          <div className="min-h-[360px] rounded border bg-card p-2">
            <CustomerDashboardMap devices={mapDevices} />
          </div>
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <article className="rounded border bg-card p-6 text-center">
                <p className="text-4xl font-semibold">
                  {consumptionCards.current.toFixed(2)} m³
                </p>
                <p className="mt-2 text-muted-foreground">Current interval</p>
              </article>
              <article className="rounded border bg-card p-6 text-center">
                <p className="text-4xl font-semibold">
                  {consumptionCards.period.toFixed(2)} m³
                </p>
                <p className="mt-2 text-muted-foreground">Last 7 Days</p>
              </article>
            </div>
            <article className="rounded border bg-card p-4">
              <h3 className="text-2xl font-semibold">Active Alarms</h3>
              <div className="mt-3 min-h-[200px]">{renderAlarmsTable()}</div>
            </article>
          </div>
          <article className="rounded border bg-card p-4 xl:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-3xl font-semibold">Water Consumption</h3>
              <p className="text-sm text-muted-foreground">Last 7 Days</p>
            </div>
            <div className="mt-4 h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartRows}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="consumption" fill="#3b82f6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>

          {mode === "meter" ? (
            <>
              <article className="rounded border bg-card p-4">
                <h3 className="text-2xl font-semibold">Meter Location</h3>
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Address</dt>
                    <dd className="text-right font-medium">
                      {unitLocationLabel ?? "No location set"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Unit</dt>
                    <dd className="text-right font-medium">{unitId}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Last seen</dt>
                    <dd className="text-right font-medium">
                      {lastSeenAt
                        ? new Date(lastSeenAt).toLocaleString()
                        : "Never"}
                    </dd>
                  </div>
                </dl>
              </article>
              <article className="rounded border bg-card p-4">
                <h3 className="text-2xl font-semibold">Meter Details</h3>
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Label</dt>
                    <dd className="text-right font-medium">{meterTitle}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Device Key</dt>
                    <dd className="text-right font-medium">{meterKey}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd className="text-right font-medium">{statusText}</dd>
                  </div>
                </dl>
              </article>
              {hasMapDetails ? (
                <article className="rounded border bg-card p-4">
                  <h3 className="text-2xl font-semibold">Coordinates</h3>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Latitude</dt>
                      <dd className="text-right font-medium">
                        {latitude?.toFixed(6)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Longitude</dt>
                      <dd className="text-right font-medium">
                        {longitude?.toFixed(6)}
                      </dd>
                    </div>
                  </dl>
                </article>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {activeTab === "ANALYTICS" ? (
        <div className="grid gap-3 xl:grid-cols-[1.4fr_0.6fr]">
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <article className="rounded border bg-card p-6 text-center">
                <p className="text-4xl font-semibold">
                  {consumptionCards.current.toFixed(2)} m³
                </p>
                <p className="mt-2 text-muted-foreground">Current interval</p>
              </article>
              <article className="rounded border bg-card p-6 text-center">
                <p className="text-4xl font-semibold">
                  {consumptionCards.period.toFixed(2)} m³
                </p>
                <p className="mt-2 text-muted-foreground">Last 7 Days</p>
              </article>
            </div>
            <article className="rounded border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-3xl font-semibold">Water Consumption</h3>
                <p className="text-sm text-muted-foreground">Last 7 Days</p>
              </div>
              <div className="mt-4 h-[440px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartRows}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" />
                    <YAxis />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="consumption"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>
          </div>
          <article className="rounded border bg-card p-4">
            <h3 className="text-3xl font-semibold">Water Meters</h3>
            {renderMeterTable()}
          </article>
        </div>
      ) : null}

      {activeTab === "DEVICES" ? (
        <div className="grid gap-4 xl:grid-cols-[1.45fr_0.7fr]">
          <article className="overflow-hidden rounded-2xl border bg-card p-4 shadow-sm md:p-5">
            {renderDeviceRoster()}
          </article>
          <div className="grid gap-4">
            <article className="overflow-hidden rounded-2xl border bg-card p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.28em] text-muted-foreground uppercase">
                    Network Snapshot
                  </p>
                  <h3 className="mt-2 text-2xl font-semibold text-foreground">
                    {meters.length} live endpoints
                  </h3>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border bg-muted/40 text-cyan-700">
                  <Gauge className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-5 grid gap-3">
                <div className="rounded-2xl border bg-muted/20 p-4">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="h-4 w-4" />
                    <span className="font-mono text-[10px] tracking-[0.24em] uppercase">
                      Unit Address
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-foreground">
                    {unitLocationLabel ?? `Unit ${unitId}`}
                  </p>
                </div>

                <div className="rounded-2xl border bg-muted/20 p-4">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <ShieldAlert className="h-4 w-4" />
                    <span className="font-mono text-[10px] tracking-[0.24em] uppercase">
                      Alarm Watch
                    </span>
                  </div>
                  {unitAlerts.length === 0 ? (
                    <div className="mt-3 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/70 px-4 py-5">
                      <p className="text-sm font-semibold text-emerald-700">
                        No active alarms
                      </p>
                      <p className="mt-1 text-sm text-emerald-600">
                        This unit is quiet right now. Tap a meter to inspect its
                        dedicated dashboard.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-5">
                      <p className="text-sm font-semibold text-amber-800">
                        {unitAlerts.length} active{" "}
                        {unitAlerts.length === 1 ? "alarm" : "alarms"}
                      </p>
                      <p className="mt-1 text-sm text-amber-700">
                        Review the alarms tab for timestamps and source details.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <Link
                href={`/devices/flow/${encodeURIComponent(unitId)}/charts`}
                className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl border bg-background px-4 py-3 text-sm font-medium text-foreground transition hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-cyan-500/60 focus-visible:outline-none"
              >
                Open aggregate charts
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </article>
          </div>
        </div>
      ) : null}

      {activeTab === "ALARMS" ? (
        <div className="grid gap-3 xl:grid-cols-[1.4fr_0.6fr]">
          <article className="rounded border bg-card p-4">
            <h3 className="text-3xl font-semibold">Alarms</h3>
            <div className="mt-3 overflow-x-auto">{renderAlarmsTable()}</div>
          </article>
          <article className="rounded border bg-card p-4">
            <h3 className="text-3xl font-semibold">Water Meters</h3>
            {renderMeterTable()}
          </article>
        </div>
      ) : null}
    </div>
  )
}
