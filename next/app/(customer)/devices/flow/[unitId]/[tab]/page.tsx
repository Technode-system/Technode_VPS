import { notFound, redirect } from "next/navigation"

import { getCustomerSessionFromCookies } from "@/lib/auth"
import {
  getCustomerFlowMeterHref,
  resolveCustomerFlowUnitId,
} from "@/lib/customer/device-navigation"
import { CustomerFlowUnitTabClient } from "@/components/customer/flow/unit-tab-client"
import { getCustomerFlowUnitDetail } from "@/lib/flow/queries"

const validTabs = new Set(["charts", "logs", "reports", "alert-settings"])

export const dynamic = "force-dynamic"

export default async function CustomerFlowUnitTabPage({
  params,
  searchParams,
}: {
  params: Promise<{ unitId: string; tab: string }>
  searchParams: Promise<{ meter?: string | string[] }>
}) {
  const { unitId, tab } = await params
  const resolvedUnitId = resolveCustomerFlowUnitId(unitId)

  if (!validTabs.has(tab)) {
    notFound()
  }

  if (tab === "charts") {
    const { meter } = await searchParams
    const meterKey = Array.isArray(meter) ? meter[0] : meter
    if (meterKey?.trim()) {
      redirect(getCustomerFlowMeterHref(unitId, meterKey.trim()))
    }
  }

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

  return <CustomerFlowUnitTabClient initialUnit={unit} tab={tab} />
}
