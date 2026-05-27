import { notFound, redirect } from "next/navigation"

import { getCustomerSessionFromCookies } from "@/lib/auth"
import { CustomerUnitTabClient } from "@/components/customer/ems/unit-tab-client"
import { AlertSettingsPageClient } from "@/components/customer/alerts/alert-settings-page-client"
import { getCustomerEmsUnitDetail } from "@/lib/ems/queries"

const validTabs = new Set(["charts", "logs", "reports", "alert-settings"])

export const dynamic = "force-dynamic"

export default async function CustomerUnitTabPage({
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

  const unit = await getCustomerEmsUnitDetail({
    customerId: session.customerId,
    unitId,
  })

  if (!unit) {
    notFound()
  }

  if (tab === "alert-settings") {
    return <AlertSettingsPageClient deviceKind="ems" fixedUnitId={unitId} />
  }

  return <CustomerUnitTabClient initialUnit={unit} tab={tab} />
}
