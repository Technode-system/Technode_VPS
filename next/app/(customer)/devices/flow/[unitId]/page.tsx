import { redirect } from "next/navigation"

import { getCustomerSessionFromCookies } from "@/lib/auth"
import { getCustomerFlowChartsHref } from "@/lib/customer/device-navigation"

export const dynamic = "force-dynamic"

export default async function CustomerFlowUnitPage({
  params,
}: {
  params: Promise<{ unitId: string }>
}) {
  const { unitId } = await params

  const session = await getCustomerSessionFromCookies()
  if (!session) {
    redirect("/login")
  }

  redirect(getCustomerFlowChartsHref(unitId))
}
