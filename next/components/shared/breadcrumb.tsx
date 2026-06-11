"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useOptionalCustomerEms } from "@/contexts/customer-ems-context";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

export function AppBreadcrumb({ className }: { className?: string }) {
  const pathname = usePathname();
  const ems = useOptionalCustomerEms();
  const pathnames = pathname.split("/").filter((x) => x);
  const isAdminArea = pathname.startsWith("/admin");

  const routeExists = (path: string) => {
    if (path === "/") return true;

    const staticRoutes = new Set([
      "/login",
      "/hidden-admin-login",
      "/dashboard",
      "/alerts",
      "/mailing-list",
      "/profile",
      "/devices/ems",
      "/devices/flow",
      "/admin",
      "/admin/dashboard",
      "/admin/companies",
      "/admin/companies/create",
      "/admin/customers",
      "/admin/customers/create",
      "/admin/devices",
      "/admin/devices/ems",
      "/admin/devices/flow",
      "/admin/docs",
      "/admin/docs/ems",
      "/admin/docs/flow-meter",
    ]);

    if (staticRoutes.has(path)) return true;
    if (/^\/admin\/devices\/ems\/[^/]+$/.test(path)) return true;
    if (/^\/admin\/devices\/flow\/[^/]+$/.test(path)) return true;
    if (/^\/admin\/companies\/[^/]+$/.test(path)) return true;
    if (/^\/devices\/ems\/[^/]+$/.test(path)) return true;
    if (/^\/devices\/ems\/[^/]+\/(charts|logs|reports|alert-settings)$/.test(path)) return true;
    if (/^\/devices\/flow\/[^/]+$/.test(path)) return true;
    if (/^\/devices\/flow\/[^/]+\/(charts|logs|reports|alert-settings)$/.test(path)) return true;
    if (/^\/devices\/flow\/[^/]+\/meters\/[^/]+$/.test(path)) return true;
    return false;
  };

  const homeHref = isAdminArea ? "/admin/dashboard" : "/dashboard";

  return (
    <Breadcrumb className={className}>
      <BreadcrumbList className="min-w-0 overflow-hidden">
        <BreadcrumbItem>
          <BreadcrumbLink href={homeHref} className="truncate">
            Home
          </BreadcrumbLink>
        </BreadcrumbItem>

        {pathnames.map((value, index) => {
          if (value === "dashboard") return null;

          const to = `/${pathnames.slice(0, index + 1).join("/")}`;
          const isLast = index === pathnames.length - 1;
          const decodedValue = decodeURIComponent(value);
          const unitDisplayName =
            (ems?.units ?? []).find((unit) => unit.unitId === decodedValue)?.displayName?.trim() ??
            null;

          const displayName = unitDisplayName
            ? unitDisplayName
            : decodedValue
                .replace(/-/g, " ")
                .replace(/\b\w/g, (l) => l.toUpperCase());

          return (
            <React.Fragment key={to}>
              <BreadcrumbSeparator />
              <BreadcrumbItem className="min-w-0">
                {isLast || !routeExists(to) ? (
                  <BreadcrumbPage className="truncate">{displayName}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink href={to} className="truncate">
                    {displayName}
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
