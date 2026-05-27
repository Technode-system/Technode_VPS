"use client"

import { useEffect, useMemo, useState } from "react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { CustomerDashboardMap } from "@/components/customer/dashboard/customer-dashboard-map"

type DashboardData = {
  daily: Array<{ date: string; consumption: number }>
  weekConsumption: number
  todayConsumption: number
}

type UnitSummary = {
  id: string
  unitId: string
  displayName: string | null
  status: string
  locationLabel: string | null
  latitude: number | null
  longitude: number | null
  deviceType: string | null
  lastSeenAt: string | null
  meterCount: number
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

export function FlowChartsPageClient({
  unitId,
  unitDisplayName,
}: {
  unitId: string
  unitDisplayName: string
}) {
  const [activeTab, setActiveTab] = useState<TabKey>("TOTAL")
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [units, setUnits] = useState<UnitSummary[]>([])
  const [alerts, setAlerts] = useState<AlertRow[]>([])

  useEffect(() => {
    let cancelled = false

    async function load() {
      const [dashboardResponse, unitsResponse, alertsResponse] = await Promise.all([
        fetch(`/api/customer/flow/${encodeURIComponent(unitId)}/dashboard`, { cache: "no-store" }),
        fetch("/api/customer/flow", { cache: "no-store" }),
        fetch("/api/customer/alerts?status=open&limit=20", { cache: "no-store" }),
      ])

      if (!cancelled && dashboardResponse.ok) {
        const data = (await dashboardResponse.json()) as { data?: DashboardData }
        setDashboard(data.data ?? null)
      }

      if (!cancelled && unitsResponse.ok) {
        const data = (await unitsResponse.json()) as { units?: UnitSummary[] }
        setUnits(data.units ?? [])
      }

      if (!cancelled && alertsResponse.ok) {
        const data = (await alertsResponse.json()) as { rows?: Array<{ id: string; title: string; severity: "critical" | "warning" | "info"; status: "open" | "closed"; unitId: string; triggeredAt: string }> }
        setAlerts(data.rows ?? [])
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [unitId])

  const mapDevices = useMemo(
    () =>
      units.map((unit) => ({
        id: unit.id,
        unitId: unit.unitId,
        displayName: unit.displayName,
        latitude: unit.latitude,
        longitude: unit.longitude,
        deviceType: unit.deviceType,
        lastSeenAt: unit.lastSeenAt,
        status: unit.status,
        locationLabel: unit.locationLabel,
      })),
    [units]
  )

  const weeklyChartRows = useMemo(() => {
    return (dashboard?.daily ?? []).map((row) => ({
      label: new Date(row.date).toLocaleDateString([], { month: "short", day: "2-digit" }),
      consumption: row.consumption,
    }))
  }, [dashboard?.daily])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`h-12 rounded border text-sm tracking-wide ${activeTab === tab ? "bg-white text-foreground" : "bg-muted/20 text-muted-foreground"}`}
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
                <p className="text-4xl font-semibold">{(dashboard?.todayConsumption ?? 0).toFixed(2)} m³</p>
                <p className="mt-2 text-muted-foreground">Consumed per day</p>
              </article>
              <article className="rounded border bg-card p-6 text-center">
                <p className="text-4xl font-semibold">{(dashboard?.weekConsumption ?? 0).toFixed(2)} m³</p>
                <p className="mt-2 text-muted-foreground">Consumed per current week</p>
              </article>
            </div>
            <article className="rounded border bg-card p-4">
              <h3 className="text-2xl font-semibold">Active Alarms</h3>
              <div className="mt-3 min-h-[200px]">
                {alerts.length === 0 ? (
                  <div className="flex h-[180px] items-center justify-center text-2xl text-muted-foreground">No alarms found</div>
                ) : (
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
                      {alerts.slice(0, 8).map((alert) => (
                        <tr key={alert.id} className="border-b border-border/60">
                          <td className="py-2">{new Date(alert.triggeredAt).toLocaleString()}</td>
                          <td className="py-2">{alert.unitId}</td>
                          <td className="py-2">Metric</td>
                          <td className="py-2">{alert.severity}</td>
                          <td className="py-2">{alert.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </article>
          </div>
          <article className="rounded border bg-card p-4 xl:col-span-2">
            <h3 className="text-3xl font-semibold">Water Consumption</h3>
            <div className="mt-4 h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartRows}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="consumption" fill="#3b82f6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
        </div>
      ) : null}

      {activeTab === "ANALYTICS" ? (
        <div className="grid gap-3 xl:grid-cols-[1.4fr_0.6fr]">
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <article className="rounded border bg-card p-6 text-center">
                <p className="text-4xl font-semibold">{(dashboard?.todayConsumption ?? 0).toFixed(2)} m³</p>
                <p className="mt-2 text-muted-foreground">Consumed per day</p>
              </article>
              <article className="rounded border bg-card p-6 text-center">
                <p className="text-4xl font-semibold">{(dashboard?.weekConsumption ?? 0).toFixed(2)} m³</p>
                <p className="mt-2 text-muted-foreground">Consumed per current week</p>
              </article>
            </div>
            <article className="rounded border bg-card p-4">
              <h3 className="text-3xl font-semibold">Water Consumption</h3>
              <div className="mt-4 h-[440px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weeklyChartRows}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" />
                    <YAxis />
                    <Tooltip />
                    <Line type="monotone" dataKey="consumption" stroke="#3b82f6" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>
          </div>
          <article className="rounded border bg-card p-4">
            <h3 className="text-3xl font-semibold">Water Meters</h3>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2">Label</th>
                  <th className="py-2">Consumed</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {units.map((unit) => (
                  <tr key={unit.id} className="border-b border-border/60">
                    <td className="py-2">{unit.displayName ?? unit.unitId}</td>
                    <td className="py-2">{(dashboard?.todayConsumption ?? 0).toFixed(2)} m³</td>
                    <td className="py-2">{unit.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        </div>
      ) : null}

      {activeTab === "DEVICES" ? (
        <div className="grid gap-3 xl:grid-cols-[1.4fr_0.6fr]">
          <article className="rounded border bg-card p-4">
            <h3 className="text-3xl font-semibold">Water Meters</h3>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2">Label</th>
                  <th className="py-2">Consumed</th>
                  <th className="py-2">Address</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {units.map((unit) => (
                  <tr key={unit.id} className="border-b border-border/60">
                    <td className="py-2">{unit.displayName ?? unit.unitId}</td>
                    <td className="py-2">{(dashboard?.weekConsumption ?? 0).toFixed(2)} m³</td>
                    <td className="py-2">{unit.locationLabel ?? "-"}</td>
                    <td className="py-2">{unit.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
          <article className="rounded border bg-card p-4">
            <h3 className="text-3xl font-semibold">Active Alarms</h3>
            <div className="mt-4 flex min-h-[240px] items-center justify-center text-2xl text-muted-foreground">
              {alerts.length === 0 ? "No alarms found" : `${alerts.length} alarms`}
            </div>
          </article>
        </div>
      ) : null}

      {activeTab === "ALARMS" ? (
        <div className="grid gap-3 xl:grid-cols-[1.4fr_0.6fr]">
          <article className="rounded border bg-card p-4">
            <h3 className="text-3xl font-semibold">Alarms</h3>
            <table className="mt-3 w-full text-sm">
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
                {alerts.map((alert) => (
                  <tr key={alert.id} className="border-b border-border/60">
                    <td className="py-2">{new Date(alert.triggeredAt).toLocaleString()}</td>
                    <td className="py-2">{alert.unitId}</td>
                    <td className="py-2">Metric</td>
                    <td className="py-2">{alert.severity}</td>
                    <td className="py-2">{alert.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
          <article className="rounded border bg-card p-4">
            <h3 className="text-3xl font-semibold">Water Meters</h3>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2">Label</th>
                  <th className="py-2">Consumed</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {units.map((unit) => (
                  <tr key={unit.id} className="border-b border-border/60">
                    <td className="py-2">{unit.displayName ?? unit.unitId}</td>
                    <td className="py-2">{(dashboard?.todayConsumption ?? 0).toFixed(2)} m³</td>
                    <td className="py-2">{unit.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">Viewing: {unitDisplayName}</p>
    </div>
  )
}
