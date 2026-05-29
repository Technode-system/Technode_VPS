import { getCustomerSessionFromCookies } from "@/lib/auth"
import { CustomerFlowDevicesPageClient } from "@/components/customer/flow/devices-page-client"
import { getCustomerFlowUnits } from "@/lib/flow/queries"

export const dynamic = "force-dynamic"

export default async function CustomerFlowDevicesPage() {
  const session = await getCustomerSessionFromCookies()
  const units = session ? await getCustomerFlowUnits(session.customerId) : []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Flow Meter Devices</h1>
        <p className="text-sm text-muted-foreground">Select a flow meter unit to inspect live slave devices, charts, and logs.</p>
      </div>

      <CustomerFlowDevicesPageClient initialUnits={units} />
    </div>
  )
}
