"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import type { DivIcon } from "leaflet"

const MapContainer = dynamic(
  () => import("react-leaflet").then((mod) => mod.MapContainer),
  { ssr: false }
)
const TileLayer = dynamic(
  () => import("react-leaflet").then((mod) => mod.TileLayer),
  { ssr: false }
)
const Marker = dynamic(
  () => import("react-leaflet").then((mod) => mod.Marker),
  { ssr: false }
)
const Popup = dynamic(() => import("react-leaflet").then((mod) => mod.Popup), {
  ssr: false,
})

export type CustomerDeviceMapData = {
  id: string
  unitId: string
  displayName: string | null
  latitude: number | null
  longitude: number | null
  deviceType: string | null
  lastSeenAt: string | null
  status: string
  locationLabel: string | null
}

type MarkerIcons = {
  onlineIcon: DivIcon
  offlineIcon: DivIcon
}

export function CustomerDashboardMap({
  devices,
}: {
  devices: CustomerDeviceMapData[]
}) {
  const [icons, setIcons] = useState<MarkerIcons | null>(null)
  const [isMounted, setIsMounted] = useState(false)
  const mappedDevices = devices.filter(
    (device) => device.latitude !== null && device.longitude !== null
  )
  const initialMapView = useMemo(() => {
    const firstDevice = mappedDevices[0]

    if (!firstDevice) {
      return {
        center: [20.5937, 78.9629] as [number, number],
        zoom: 5,
      }
    }

    if (mappedDevices.length === 1) {
      return {
        center: [firstDevice.latitude!, firstDevice.longitude!] as [
          number,
          number,
        ],
        zoom: 12,
      }
    }

    return {
      center: [firstDevice.latitude!, firstDevice.longitude!] as [
        number,
        number,
      ],
      zoom: 8,
    }
  }, [mappedDevices])

  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    if (!isMounted) {
      return
    }

    const timer = window.setTimeout(() => {
      window.dispatchEvent(new Event("resize"))
    }, 0)

    return () => {
      window.clearTimeout(timer)
    }
  }, [isMounted])

  useEffect(() => {
    let active = true

    async function loadIcons() {
      const { divIcon } = await import("leaflet")
      const onlineIcon = divIcon({
        className: "",
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:#22c55e;border:3px solid white;box-shadow:0 8px 24px rgba(34,197,94,0.35);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      })

      const offlineIcon = divIcon({
        className: "",
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:#ef4444;border:3px solid white;box-shadow:0 8px 24px rgba(239,68,68,0.35);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      })

      if (active) {
        setIcons({ onlineIcon, offlineIcon })
      }
    }

    loadIcons().catch(() => {
      if (active) {
        setIcons(null)
      }
    })

    return () => {
      active = false
    }
  }, [])

  if (!isMounted) {
    return (
      <div className="app-card-surface relative h-[400px] w-full overflow-hidden rounded-[24px] border bg-slate-50 dark:bg-slate-900">
        <div className="h-full w-full animate-pulse bg-slate-200/70 dark:bg-slate-800/70" />
      </div>
    )
  }

  return (
    <div className="app-card-surface relative h-[400px] w-full overflow-hidden rounded-[24px] border bg-slate-50 dark:bg-slate-900">
      <MapContainer
        center={initialMapView.center}
        zoom={initialMapView.zoom}
        scrollWheelZoom={true}
        style={{ height: "100%", minHeight: "400px", width: "100%", zIndex: 0 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {icons &&
          mappedDevices.map((device) => {
            const isOnline = device.status.toLowerCase() === "online"
            const routePrefix =
              device.deviceType?.toLowerCase() === "flow-meter" ? "flow" : "ems"
            return (
              <Marker
                key={device.id}
                position={[device.latitude!, device.longitude!]}
                icon={isOnline ? icons.onlineIcon : icons.offlineIcon}
              >
                <Popup autoPan={false}>
                  <div className="-mx-[19px] -my-[13px] min-w-[150px] p-3 text-foreground">
                    <div className="flex flex-col gap-0.5">
                      <h4 className="text-[13px] leading-none font-semibold">
                        {device.displayName ?? device.unitId}
                      </h4>
                      <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                        {device.deviceType ?? "EMS"}
                      </p>
                    </div>

                    <div className="mt-2.5 text-[11px] leading-tight">
                      <span className="font-medium text-foreground">
                        {device.locationLabel || "No location label"}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2.5 text-[10px] font-medium">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            backgroundColor: isOnline ? "#22c55e" : "#ef4444",
                          }}
                        />
                        <span
                          className={
                            isOnline ? "text-green-600" : "text-red-500"
                          }
                        >
                          {device.status.toUpperCase()}
                        </span>
                      </div>

                      {isOnline && device.lastSeenAt && (
                        <span className="text-muted-foreground">
                          {new Date(device.lastSeenAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>

                    <div className="mt-3">
                      <Link
                        href={`/devices/${routePrefix}/${device.unitId}`}
                        className="block w-full rounded-[6px] bg-primary py-1.5 text-center text-[10px] font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-90 active:scale-95"
                      >
                        View Details
                      </Link>
                    </div>
                  </div>
                </Popup>
              </Marker>
            )
          })}
      </MapContainer>
      {mappedDevices.length === 0 ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
          <p className="rounded-full border bg-white/90 px-3 py-1 text-xs text-muted-foreground shadow-sm">
            No mapped coordinates available for this device yet
          </p>
        </div>
      ) : null}
    </div>
  )
}
