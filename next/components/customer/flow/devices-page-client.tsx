"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { buildFlowDeviceGroups } from "@/lib/flow/device-view"

type LatestMeter = {
  meterKey: string
  name: string
  label: string | null
}

type CustomerUnitSummary = {
  id: string
  unitId: string
  displayName: string | null
  status: string
  locationLabel: string | null
  lastSeenAt: string | null
  meterCount: number
  latestMeters: LatestMeter[]
}

function statusClasses(status: string) {
  return status.toLowerCase() === "online"
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : "border-rose-200 bg-rose-50 text-rose-700"
}

export function CustomerFlowDevicesPageClient({
  initialUnits,
}: {
  initialUnits: CustomerUnitSummary[]
}) {
  const router = useRouter()
  const [units, setUnits] = useState(initialUnits)
  const [hasRefreshError, setHasRefreshError] = useState(false)

  useEffect(() => {
    const topUnits = units.slice(0, 8)
    for (const unit of topUnits) {
      router.prefetch(`/devices/flow/${unit.unitId}`)
      router.prefetch(`/devices/flow/${unit.unitId}/charts`)
      router.prefetch(`/devices/flow/${unit.unitId}/logs`)
      router.prefetch(`/devices/flow/${unit.unitId}/alert-settings`)
      for (const meter of unit.latestMeters) {
        router.prefetch(`/devices/flow/${unit.unitId}/charts?meter=${meter.meterKey}`)
      }
    }
  }, [router, units])

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const response = await fetch("/api/customer/flow", { cache: "no-store" })
        if (!response.ok) {
          if (!cancelled && !hasRefreshError) {
            setHasRefreshError(true)
            toast.error("Unable to refresh flow devices right now")
          }
          return
        }

        const data = (await response.json()) as {
          units?: CustomerUnitSummary[]
        }
        if (!cancelled) {
          setUnits(data.units ?? [])
          if (hasRefreshError) {
            setHasRefreshError(false)
            toast.success("Flow device list reconnected")
          }
        }
      } catch {
        if (!cancelled && !hasRefreshError) {
          setHasRefreshError(true)
          toast.error("Unable to refresh flow devices right now")
        }
      }
    }

    const interval = window.setInterval(() => {
      void load()
    }, 20_000)

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [hasRefreshError])

  const groups = buildFlowDeviceGroups(units)

  return (
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {groups.map((group) => (
        <motion.article
          key={group.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="rounded-2xl bg-[#2b3242] p-[1px] shadow-[0_20px_30px_-20px_rgba(43,50,66,0.9)]"
        >
          <div className="card-glow rounded-[15px] bg-card p-5 transition hover:translate-y-[-2px]">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                Flow Unit
              </p>
              <p className="mt-2 truncate text-lg font-semibold">{group.title}</p>
            </div>

            <div className="mt-3">
              <span
                className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${statusClasses(group.status)}`}
              >
                {group.status}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {group.locationLabel ?? "No location set"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Slave devices in latest snapshot: {group.meterCount}
            </p>
            <div className="mt-4 space-y-2">
              {group.devices.map((device) => (
                <Link
                  key={device.meterKey}
                  href={device.href}
                  className="flex items-center justify-between rounded-xl border border-border/70 px-3 py-2 text-sm transition hover:bg-muted/30"
                >
                  <span className="font-medium">{device.title}</span>
                  <span className="text-xs text-muted-foreground">Slave {device.meterKey}</span>
                </Link>
              ))}
            </div>
            <div className="mt-4">
              <Link
                href={`/devices/flow/${group.unitId}`}
                className="inline-flex text-sm font-medium text-primary hover:underline"
              >
                Open Unit
              </Link>
            </div>
          </div>
        </motion.article>
      ))}
      {units.length === 0 ? (
        <article className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground shadow-sm">
          No Flow Meter units are assigned to this customer.
        </article>
      ) : null}
    </section>
  )
}
