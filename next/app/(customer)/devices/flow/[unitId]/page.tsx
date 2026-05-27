import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function CustomerFlowUnitOverviewPage({
  params,
}: {
  params: Promise<{ unitId: string }>
}) {
  const { unitId } = await params
  redirect(`/devices/flow/${encodeURIComponent(unitId)}/charts`)
}
