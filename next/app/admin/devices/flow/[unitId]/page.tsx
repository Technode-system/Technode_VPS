import { notFound } from "next/navigation"

import { AdminFlowUnitEditor } from "@/components/admin/flow/unit-editor"
import { getAdminFlowUnit } from "@/lib/flow/queries"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export default async function AdminEmsUnitPage({
  params,
}: {
  params: Promise<{ unitId: string }>
}) {
  const { unitId } = await params
  const [unit, customers] = await Promise.all([
    getAdminFlowUnit(unitId),
    prisma.customer.findMany({
      orderBy: { customer_id: "asc" },
      select: {
        customer_id: true,
        customer_representative: true,
        email: true,
        company: {
          select: {
            name: true,
          },
        },
      },
    }),
  ])

  if (!unit) {
    notFound()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{unit.unitId}</h1>
        <p className="text-sm text-muted-foreground">
          Assign the unit, maintain location/status metadata, and inspect discovered slave devices.
        </p>
      </div>

      <AdminFlowUnitEditor unit={unit} customers={customers} />
    </div>
  )
}
