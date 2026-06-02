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

function statusLabel(mode: FlowChartsMode, selectedMeterKey: string | null, meterKey: string) {
  if (mode === "meter" && selectedMeterKey === meterKey) {
    return "Selected"
  }

  return "Available"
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
        fetch("/api/customer/alerts?status=open&limit=20", { cache: "no-store" }),
      ])

      if (!cancelled && dashboardResponse.ok) {
        const data = (await dashboardResponse.json()) as { data?: DashboardData }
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

  const selectedMeter = meters.find((meter) => meter.meterKey === meterKey) ?? null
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
    current: dashboard?.currentBucketConsumption ?? dashboard?.todayConsumption ?? 0,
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
        <div className="rounded-[28px] border border-sky-500/20 bg-[linear-gradient(145deg,rgba(7,18,38,0.96),rgba(15,23,42,0.94))] p-5 text-slate-100 shadow-[0_30px_80px_-45px_rgba(2,12,27,0.95)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-cyan-300/80">
                Field Network
              </p>
              <h3 className="text-2xl font-semibold text-white">Water meters on this unit</h3>
              <p className="max-w-2xl text-sm text-slate-300">
                Tap any meter row to open its dedicated dashboard. The aggregate charts
                stay at unit level; this roster is the fastest way to inspect one line.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-400">
                  Total
                </p>
                <p className="mt-2 text-xl font-semibold text-white">{meters.length}</p>
              </div>
              <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/10 px-3 py-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-cyan-200/80">
                  Unit
                </p>
                <p className="mt-2 truncate font-semibold text-white">{unitId}</p>
              </div>
              <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-3 col-span-2 sm:col-span-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-emerald-200/80">
                  Mode
                </p>
                <p className="mt-2 font-semibold text-white">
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
                className="group block rounded-[26px] border border-slate-200/80 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(248,250,252,0.94))] p-4 shadow-[0_20px_45px_-32px_rgba(15,23,42,0.55)] transition duration-200 hover:-translate-y-0.5 hover:border-cyan-300/70 hover:shadow-[0_28px_60px_-34px_rgba(8,145,178,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-950 text-cyan-300 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
                      <Waves className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] uppercase tracking-[0.24em] text-slate-400">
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
                      <h4 className="mt-2 truncate text-lg font-semibold text-slate-950">
                        {meter.label ?? meter.name}
                      </h4>
                      <p className="mt-1 text-sm text-slate-500">
                        Dedicated meter dashboard with consumption, alarms, and location.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-3 lg:min-w-[420px]">
                    <div className="rounded-2xl border border-slate-200 bg-white/80 px-3 py-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-400">
                        Device Key
                      </p>
                      <p className="mt-2 text-base font-semibold text-slate-950">{meter.meterKey}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white/80 px-3 py-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-400">
                        Address
                      </p>
                      <p className="mt-2 truncate text-sm font-medium text-slate-700">
                        Unit {unitId}
                      </p>
                    </div>
                    <div className="flex min-h-[76px] items-center justify-between rounded-2xl border border-slate-200 bg-white/80 px-3 py-3">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-400">
                          Open
                        </p>
                        <p className="mt-2 text-sm font-medium text-slate-700">Meter view</p>
                      </div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-950 text-cyan-300 transition group-hover:translate-x-0.5 group-hover:text-cyan-200">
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
              <td className="py-2">{new Date(alert.triggeredAt).toLocaleString()}</td>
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
            className={`relative min-h-[52px] rounded-2xl border px-3 text-sm font-semibold tracking-[0.18em] uppercase transition duration-200 ${
              activeTab === tab
                ? "border-white/70 bg-[linear-gradient(145deg,rgba(255,255,255,0.96),rgba(240,249,255,0.92))] text-slate-950 shadow-[0_18px_42px_-28px_rgba(14,165,233,0.32)]"
                : "border-transparent bg-slate-100/55 text-slate-500 hover:border-slate-200/80 hover:bg-white/78 hover:text-slate-700"
            }`}
          >
            {activeTab === tab ? (
              <>
                <span className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/75 to-transparent" />
                <span className="pointer-events-none absolute inset-y-2 left-2 w-1 rounded-full bg-gradient-to-b from-sky-400 to-cyan-500" />
              </>
            ) : null}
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
                <p className="text-4xl font-semibold">{consumptionCards.current.toFixed(2)} m³</p>
                <p className="mt-2 text-muted-foreground">Current interval</p>
              </article>
              <article className="rounded border bg-card p-6 text-center">
                <p className="text-4xl font-semibold">{consumptionCards.period.toFixed(2)} m³</p>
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
                      {lastSeenAt ? new Date(lastSeenAt).toLocaleString() : "Never"}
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
                      <dd className="text-right font-medium">{latitude?.toFixed(6)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Longitude</dt>
                      <dd className="text-right font-medium">{longitude?.toFixed(6)}</dd>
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
                <p className="text-4xl font-semibold">{consumptionCards.current.toFixed(2)} m³</p>
                <p className="mt-2 text-muted-foreground">Current interval</p>
              </article>
              <article className="rounded border bg-card p-6 text-center">
                <p className="text-4xl font-semibold">{consumptionCards.period.toFixed(2)} m³</p>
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
          <article className="overflow-hidden rounded-[30px] border border-slate-200/80 bg-card p-4 md:p-5">
            {renderDeviceRoster()}
          </article>
          <div className="grid gap-4">
            <article className="overflow-hidden rounded-[30px] border border-slate-900/10 bg-[radial-gradient(circle_at_top,_rgba(8,145,178,0.12),transparent_42%),linear-gradient(180deg,rgba(255,255,255,0.98),rgba(241,245,249,0.96))] p-5 shadow-[0_22px_48px_-34px_rgba(15,23,42,0.45)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-slate-400">
                    Network Snapshot
                  </p>
                  <h3 className="mt-2 text-2xl font-semibold text-slate-950">
                    {meters.length} live endpoints
                  </h3>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-200 bg-cyan-50 text-cyan-700">
                  <Gauge className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-5 grid gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white/80 p-4">
                  <div className="flex items-center gap-2 text-slate-500">
                    <MapPin className="h-4 w-4" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.24em]">
                      Unit Address
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-slate-800">
                    {unitLocationLabel ?? `Unit ${unitId}`}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white/80 p-4">
                  <div className="flex items-center gap-2 text-slate-500">
                    <ShieldAlert className="h-4 w-4" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.24em]">
                      Alarm Watch
                    </span>
                  </div>
                  {unitAlerts.length === 0 ? (
                    <div className="mt-3 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/70 px-4 py-5">
                      <p className="text-sm font-semibold text-emerald-700">No active alarms</p>
                      <p className="mt-1 text-sm text-emerald-600">
                        This unit is quiet right now. Tap a meter to inspect its dedicated dashboard.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-5">
                      <p className="text-sm font-semibold text-amber-800">
                        {unitAlerts.length} active {unitAlerts.length === 1 ? "alarm" : "alarms"}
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
                className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-2xl border border-slate-300 bg-slate-950 px-4 py-3 text-sm font-medium text-cyan-200 transition hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60"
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
