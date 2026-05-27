import { notFound, redirect } from "next/navigation"

import { getCustomerSessionFromCookies } from "@/lib/auth"
import { CustomerFlowUnitTabClient } from "@/components/customer/flow/unit-tab-client"
import { getCustomerFlowUnitDetail } from "@/lib/flow/queries"

const validTabs = new Set(["charts", "logs", "reports", "alert-settings"])

export const dynamic = "force-dynamic"

export default async function CustomerFlowUnitTabPage({
  params,
}: {
  params: Promise<{ unitId: string; tab: string }>
}) {
  const { unitId, tab } = await params

  if (!validTabs.has(tab)) {
    notFound()
  }

  const session = await getCustomerSessionFromCookies()
  if (!session) {
    redirect("/login")
  }

  const unit = await getCustomerFlowUnitDetail({
    customerId: session.customerId,
    unitId,
  })

  if (!unit) {
    notFound()
  }

  return <CustomerFlowUnitTabClient initialUnit={unit} tab={tab} />
}
