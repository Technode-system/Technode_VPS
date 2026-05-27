"use client"

import { usePathname, useRouter } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import {
  Home,
  User,
  LogOut,
  ChevronRight,
  BarChart3,
  Table,
  Cpu,
  Zap,
  CircuitBoard,
  BellRing,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { useUser } from "@/contexts/user-context"
import { useCustomerEms } from "@/contexts/customer-ems-context"
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar"
import { SidebarDeviceSkeleton } from "@/components/customer/ems/page-skeleton"

type RecentAlert = {
  id: string
  title: string
  severity: "critical" | "warning" | "info"
  unitId: string
  triggeredAt: string
}

export function CustomerSidebar({
  companySidebarImageUrl,
  companyName,
}: {
  companySidebarImageUrl: string
  companyName: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, clearUser } = useUser()
  const { state } = useSidebar()
  const { units, isUnitsLoading: devicesLoading } = useCustomerEms()
  const isCollapsed = state === "collapsed"
  const [recentAlerts, setRecentAlerts] = useState<RecentAlert[]>([])

  const formatUnitId = (value: string) => {
    if (value.length <= 18) {
      return value
    }

    return `${value.slice(0, 8)}...${value.slice(-6)}`
  }

  const getTypeLabel = (deviceType: string | null) => {
    return deviceType === "flow-meter" ? "FLOW" : "EMS"
  }

  const getTypeIcon = (deviceType: string | null) => {
    return deviceType === "flow-meter" ? Cpu : Zap
  }

  const unitDisplayName = (unit: { unitId: string; displayName: string | null }) =>
    unit.displayName?.trim() || unit.unitId
  const unitTooltipLabel = (unit: { unitId: string; displayName: string | null }) =>
    unit.displayName?.trim()
      ? `${unit.displayName.trim()} (${unit.unitId})`
      : unit.unitId

  const deviceRoutePrefix = (deviceType: string | null) =>
    deviceType?.toLowerCase() === "flow-meter" ? "flow" : "ems"
  const overviewHrefForUnit = (unitId: string, deviceType: string | null) =>
    `/devices/${deviceRoutePrefix(deviceType)}/${encodeURIComponent(unitId)}`

  const alertSeverityClass = (severity: RecentAlert["severity"]) => {
    if (severity === "critical") return "text-rose-300"
    if (severity === "warning") return "text-amber-300"
    return "text-sky-300"
  }

  const recentAlertsLabel = useMemo(() => {
    if (recentAlerts.length === 0) {
      return "No open alerts"
    }

    return `${recentAlerts.length} open alert${recentAlerts.length === 1 ? "" : "s"}`
  }, [recentAlerts.length])

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const response = await fetch("/api/customer/alerts?mode=recent&limit=5", {
          cache: "no-store",
        })
        if (!response.ok) {
          return
        }

        const data = (await response.json()) as { rows?: RecentAlert[] }
        if (!cancelled) {
          setRecentAlerts(data.rows ?? [])
        }
      } catch {
        // keep previous sidebar state on transient failures
      }
    }

    void load()
    const interval = window.setInterval(() => {
      void load()
    }, 20_000)

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [])

  const isActive = (url: string, hasChildren = false) => {
    if (pathname === url) return true
    if (hasChildren) return pathname.startsWith(url + "/")
    return false
  }

  const handleLogout = async () => {
    clearUser()
    try {
      await fetch("/api/auth/logout", { method: "POST" })
    } finally {
      router.push("/login")
      router.refresh()
    }
  }

  return (
    <Sidebar
      collapsible="icon"
      className="[&_[data-sidebar=sidebar]]:scrollbar-thin [&_[data-sidebar=sidebar]]:scrollbar-track-transparent [&_[data-sidebar=sidebar]]:scrollbar-thumb-border/40 hover:[&_[data-sidebar=sidebar]]:scrollbar-thumb-border/60 [&_[data-sidebar=sidebar]]:scrollbar-thumb-rounded-full"
    >
      <SidebarContent className="gap-0">
        <SidebarGroup className="pb-1">
          {state === "expanded" && (
            <Link
              href="/dashboard"
              className="mx-3 mt-1 flex items-center justify-center rounded-[26px] border border-white/10 bg-white/8 px-4 py-3 shadow-[0_18px_40px_-30px_rgba(15,23,42,0.85)]"
            >
              <Image
                src={companySidebarImageUrl}
                alt={companyName}
                width={140}
                height={60}
                className="h-10 w-auto object-contain"
                priority
                unoptimized
              />
            </Link>
          )}
        </SidebarGroup>

        <SidebarGroup className="py-2">
          <SidebarGroupLabel className="text-xs font-semibold tracking-[0.2em] text-sky-100/55 uppercase">
            Main
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isActive("/dashboard")}
                  tooltip="Dashboard"
                  onClick={() => router.push("/dashboard")}
                  className={cn(
                    state === "expanded" &&
                      isActive("/dashboard") &&
                      "bg-white/12 font-medium text-white shadow-[inset_3px_0_0_rgb(103_232_249)]"
                  )}
                >
                  <Home />
                  <span>Dashboard</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isActive("/alerts")}
                  tooltip="Alerts"
                  onClick={() => router.push("/alerts")}
                  className={cn(
                    state === "expanded" &&
                      isActive("/alerts") &&
                      "border-l-4 border-cyan-300 bg-white/12 pl-2 font-medium text-white"
                  )}
                >
                  <BellRing />
                  <span>Alerts</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isActive("/mailing-list")}
                  tooltip="Mailing List"
                  onClick={() => router.push("/mailing-list")}
                  className={cn(
                    state === "expanded" &&
                      isActive("/mailing-list") &&
                      "border-l-4 border-cyan-300 bg-white/12 pl-2 font-medium text-white"
                  )}
                >
                  <Users />
                  <span>Mailing List</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {state === "expanded" ? (
          <SidebarGroup className="pt-0 pb-2">
            <SidebarGroupLabel className="text-xs font-semibold tracking-[0.2em] text-sky-100/55 uppercase">
              Active Alerts
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <div className="mx-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                <p className="text-[11px] text-sky-100/70">{recentAlertsLabel}</p>
                <div className="mt-2 space-y-2">
                  {recentAlerts.slice(0, 4).map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => router.push("/alerts")}
                      className="flex w-full flex-col rounded-lg border border-white/10 bg-white/6 px-2 py-1.5 text-left transition hover:bg-white/12"
                    >
                      <span className={cn("truncate text-xs font-semibold", alertSeverityClass(alert.severity))}>
                        {alert.title}
                      </span>
                      <span className="truncate text-[10px] text-sky-100/70">
                        {alert.unitId} • {new Date(alert.triggeredAt).toLocaleString()}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}

        <SidebarGroup className="pt-0 pb-1">
          <SidebarGroupLabel className="text-xs font-semibold tracking-[0.2em] text-sky-100/55 uppercase">
            Devices
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {devicesLoading ? (
                <SidebarDeviceSkeleton />
              ) : units.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-sky-100/50">
                  No devices assigned
                </div>
              ) : isCollapsed ? (
                units.map((unit) => {
                  const DeviceIcon = getTypeIcon(unit.deviceType)
                  const routePrefix = deviceRoutePrefix(unit.deviceType)
                  const isUnitActive = pathname.includes(
                    `/devices/${routePrefix}/${unit.unitId}`
                  )

                  return (
                    <SidebarMenuItem key={unit.unitId}>
                      <SidebarMenuButton
                        isActive={isUnitActive}
                        tooltip={unitTooltipLabel(unit)}
                        onClick={() =>
                          router.push(overviewHrefForUnit(unit.unitId, unit.deviceType))
                        }
                        className="cursor-pointer"
                      >
                        <DeviceIcon className="h-4 w-4 shrink-0" />
                        <span>
                          {unit.displayName?.trim()
                            ? `${unit.displayName.trim()} · ${formatUnitId(unit.unitId)}`
                            : formatUnitId(unit.unitId)}
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })
              ) : (
                units.map((unit) => {
                  const DeviceIcon = getTypeIcon(unit.deviceType)
                  const routePrefix = deviceRoutePrefix(unit.deviceType)
                  const unitBasePath = `/devices/${routePrefix}/${unit.unitId}`

                  return (
                    <Collapsible
                      key={unit.unitId}
                      asChild
                      defaultOpen={pathname.includes(unitBasePath)}
                      className="group/unit"
                    >
                      <SidebarMenuItem>
                        <div className="flex items-center gap-1">
                          <SidebarMenuButton
                            isActive={pathname.includes(unitBasePath)}
                            tooltip={unitTooltipLabel(unit)}
                            onClick={() =>
                              router.push(overviewHrefForUnit(unit.unitId, unit.deviceType))
                            }
                            className={cn(
                              "cursor-pointer",
                              state === "expanded" &&
                                pathname.includes(unitBasePath) &&
                                "bg-white/12 font-medium text-white shadow-[inset_3px_0_0_rgb(103_232_249)]"
                            )}
                          >
                            <DeviceIcon className="h-4 w-4 shrink-0" />
                            <span className="flex min-w-0 flex-1 flex-col leading-tight">
                              <span
                                className={cn(
                                  "text-[10px] font-semibold tracking-[0.18em]",
                                  !unit.displayName?.trim() && "uppercase",
                                  pathname.includes(unitBasePath)
                                    ? "text-sky-100"
                                    : "text-sky-100/60"
                                )}
                              >
                                {unit.displayName?.trim() ??
                                  getTypeLabel(unit.deviceType)}
                              </span>
                              <span className="truncate font-mono text-xs text-sky-50/70">
                                {formatUnitId(unit.unitId)}
                              </span>
                            </span>
                            {state === "expanded" && (
                              <>
                                {unit.status?.toLowerCase() === "online" ? (
                                  <Wifi className="h-3 w-3 text-emerald-400" />
                                ) : (
                                  <WifiOff className="h-3 w-3 text-rose-400" />
                                )}
                              </>
                            )}
                          </SidebarMenuButton>

                          {state === "expanded" && (
                            <CollapsibleTrigger asChild>
                              <button
                                type="button"
                                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-sky-100/70 transition hover:bg-white/12 hover:text-white"
                                aria-label={`Toggle ${unitDisplayName(unit)} menu`}
                              >
                                <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-data-[state=open]/unit:rotate-90" />
                              </button>
                            </CollapsibleTrigger>
                          )}
                        </div>

                        {state === "expanded" && (
                          <CollapsibleContent>
                            <div>
                              <SidebarMenuSub className="border-l-white/15">
                                <SidebarMenuSubItem>
                                  <SidebarMenuSubButton
                                    href={`${unitBasePath}/charts`}
                                    isActive={pathname.startsWith(`${unitBasePath}/charts`)}
                                    className={cn(
                                      "transition-colors",
                                      pathname.startsWith(`${unitBasePath}/charts`)
                                        ? "bg-white/12 font-medium text-white before:absolute before:top-1/2 before:-left-[9px] before:h-4 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-cyan-300"
                                        : "hover:bg-white/8"
                                    )}
                                  >
                                    <BarChart3 className="mr-1 h-3.5 w-3.5" />
                                    <span className="flex-1 truncate">
                                      Charts
                                    </span>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                                <SidebarMenuSubItem>
                                  <SidebarMenuSubButton
                                    href={`${unitBasePath}/logs`}
                                    isActive={pathname.startsWith(`${unitBasePath}/logs`)}
                                    className={cn(
                                      "transition-colors",
                                      pathname.startsWith(`${unitBasePath}/logs`)
                                        ? "bg-white/12 font-medium text-white before:absolute before:top-1/2 before:-left-[9px] before:h-4 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-cyan-300"
                                        : "hover:bg-white/8"
                                    )}
                                  >
                                    <Table className="mr-1 h-3.5 w-3.5" />
                                    <span className="flex-1 truncate">
                                      Logs
                                    </span>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                                <SidebarMenuSubItem>
                                  <SidebarMenuSubButton
                                    href={`${unitBasePath}/reports`}
                                    isActive={pathname.startsWith(`${unitBasePath}/reports`)}
                                    className={cn(
                                      "transition-colors",
                                      pathname.startsWith(`${unitBasePath}/reports`)
                                        ? "bg-white/12 font-medium text-white before:absolute before:top-1/2 before:-left-[9px] before:h-4 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-cyan-300"
                                        : "hover:bg-white/8"
                                    )}
                                  >
                                    <CircuitBoard className="mr-1 h-3.5 w-3.5" />
                                    <span className="flex-1 truncate">
                                      Reports
                                    </span>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                                <SidebarMenuSubItem>
                                  <SidebarMenuSubButton
                                    href={`${unitBasePath}/alert-settings`}
                                    isActive={pathname.startsWith(`${unitBasePath}/alert-settings`)}
                                    className={cn(
                                      "transition-colors",
                                      pathname.startsWith(`${unitBasePath}/alert-settings`)
                                        ? "bg-white/12 font-medium text-white before:absolute before:top-1/2 before:-left-[9px] before:h-4 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-cyan-300"
                                        : "hover:bg-white/8"
                                    )}
                                  >
                                    <BellRing className="mr-1 h-3.5 w-3.5" />
                                    <span className="flex-1 truncate">
                                      Alert Settings
                                    </span>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              </SidebarMenuSub>
                            </div>
                          </CollapsibleContent>
                        )}
                      </SidebarMenuItem>
                    </Collapsible>
                  )
                })
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarSeparator />
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={isActive("/profile")}
              tooltip="Profile"
              onClick={() => router.push("/profile")}
              className={cn(
                "h-auto w-full py-2.5",
                state === "collapsed" && "h-10 justify-center px-0 py-0",
                isActive("/profile")
                  ? cn(
                      "bg-primary/10",
                      state === "expanded" &&
                        "shadow-[inset_3px_0_0_rgb(103_232_249)]"
                    )
                  : "hover:bg-white/8"
              )}
            >
              <div
                className={cn(
                  "flex w-full items-center gap-3",
                  state === "collapsed" && "w-auto justify-center"
                )}
              >
                <div
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary",
                    state === "collapsed" && "h-6 w-6"
                  )}
                >
                  <User className="h-4 w-4" />
                </div>
                {state === "expanded" && (
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium">
                      {user?.customerRepresentative || "My Profile"}
                    </span>
                    <span className="truncate text-xs text-sky-100/60">
                      {user?.email || "View profile"}
                    </span>
                  </div>
                )}
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Sign Out"
              onClick={handleLogout}
              className="mb-2 w-full cursor-pointer text-rose-200 hover:bg-rose-500/12 hover:text-white"
            >
              <LogOut
                className={cn("h-4 w-4", state === "expanded" && "ml-2")}
              />
              {state === "expanded" && (
                <span className="font-medium">Logout</span>
              )}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
