import { notFound, redirect } from "next/navigation"

import { FlowChartsPageClient } from "@/components/customer/flow/charts-page-client"
import { getCustomerSessionFromCookies } from "@/lib/auth"
import { resolveCustomerFlowUnitId } from "@/lib/customer/device-navigation"
import { getCustomerFlowUnitDetail } from "@/lib/flow/queries"

export const dynamic = "force-dynamic"

export default async function CustomerFlowMeterPage({
  params,
}: {
  params: Promise<{ unitId: string; meterKey: string }>
}) {
  const { unitId, meterKey } = await params
  const resolvedUnitId = resolveCustomerFlowUnitId(unitId)

  const session = await getCustomerSessionFromCookies()
  if (!session) {
    redirect("/login")
  }

  const unit = await getCustomerFlowUnitDetail({
    customerId: session.customerId,
    unitId: resolvedUnitId,
  })

  if (!unit) {
    notFound()
  }

  const meterMap = new Map<string, { meterKey: string; name: string; label: string | null }>()

  for (const meter of unit.latestMeters) {
    meterMap.set(meter.meterKey, {
      meterKey: meter.meterKey,
      name: meter.name,
      label: meter.label ?? null,
    })
  }

  for (const log of unit.logs) {
    for (const meter of log.meters) {
      if (!meterMap.has(meter.meterKey)) {
        meterMap.set(meter.meterKey, {
          meterKey: meter.meterKey,
          name: meter.name,
          label: meter.label ?? null,
        })
      }
    }
  }

  const meters = Array.from(meterMap.values())
  const selectedMeter = meters.find((meter) => meter.meterKey === meterKey)

  if (!selectedMeter) {
    notFound()
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">
          {selectedMeter.label ?? selectedMeter.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {unit.displayName?.trim() || unit.unitId}
        </p>
      </div>
      <FlowChartsPageClient
        mode="meter"
        unitId={unit.unitId}
        unitDisplayName={unit.displayName?.trim() || unit.unitId}
        unitStatus={unit.status}
        unitLocationLabel={unit.locationLabel}
        latitude={unit.latitude}
        longitude={unit.longitude}
        deviceType={unit.deviceType}
        lastSeenAt={unit.lastSeenAt}
        meterKey={selectedMeter.meterKey}
        meters={meters}
      />
    </div>
  )
}
