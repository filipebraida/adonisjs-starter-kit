import { Link } from "@inertiajs/react";
import {
  ArrowLeft,
  Building2,
  ChartNoAxesColumn,
  Inbox,
  ListChecks,
  Wallet,
} from "lucide-react";

import { Button } from "@workspace/ui/components/button";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@workspace/ui/components/sidebar";

import type { TabItem } from "@web/app/core/ui/app/navigation_types";
import { AppLogo } from "@web/app/core/ui/components/app_logo";
import Breadcrumbs from "@web/app/core/ui/components/breadcrumbs";
import { NavSidebarMain } from "@web/app/core/ui/components/nav_sidebar_main";
import { TabBar } from "@web/app/core/ui/components/tab_bar";

import { cn } from "@workspace/ui/lib/utils";

import type { Copy } from "./purchase_requests_copy";

/** The admin shell's structure, with the purchasing example's destinations in place of the starter's. */
export function PurchaseShell({
  copy,
  breadcrumbs,
  waiting = 4,
  backTo,
  children,
}: React.PropsWithChildren<{
  copy: Copy;
  breadcrumbs: { label: string; href?: string }[];
  /** How many requests this person can decide. */
  waiting?: number;
  /** On a phone, a page that is one step of a task: this way back takes the place of the trail and of the tab bar. */
  backTo?: { label: string; href: string };
}>) {
  const items: TabItem[] = [
    {
      title: copy.nav.approvals,
      url: "/approvals",
      icon: ListChecks,
      count: waiting,
    },
    { title: copy.nav.requests, url: "/requests", icon: Inbox },
    { title: copy.nav.suppliers, url: "/suppliers", icon: Building2 },
    { title: copy.nav.budget, url: "/budget", icon: Wallet },
    { title: copy.nav.reports, url: "/reports", icon: ChartNoAxesColumn },
  ];

  return (
    <div className={cn("flex h-svh flex-col", backTo && "max-md:pb-safe")}>
      <SidebarProvider className="min-h-0 flex-1 overflow-hidden contain-layout">
        <Sidebar variant="inset" collapsible="icon">
          <SidebarHeader>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton size="lg" asChild>
                  <div>
                    <AppLogo />
                  </div>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>
          <SidebarContent>
            <NavSidebarMain items={[{ title: copy.nav.label, items }]} />
          </SidebarContent>
        </Sidebar>
        <SidebarInset className="overflow-hidden">
          <header
            data-shell-header
            className="flex h-16 shrink-0 items-center gap-2 border-b px-4 md:px-6"
          >
            {backTo && (
              <Button variant="ghost" className="-ms-2 md:hidden" asChild>
                <Link href={backTo.href}>
                  <ArrowLeft data-icon="inline-start" />
                  {backTo.label}
                </Link>
              </Button>
            )}
            <div className={cn(backTo && "max-md:hidden")}>
              <Breadcrumbs
                breadcrumbs={[{ label: copy.crumb }, ...breadcrumbs]}
              />
            </div>
          </header>
          <div
            className={cn(
              "flex flex-1 flex-col gap-4 overflow-y-auto px-4 md:px-6 md:pt-2 md:pb-4",
              backTo ? "pb-4" : "pb-24 max-md:scroll-pb-24",
            )}
          >
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
      {!backTo && (
        <div className="md:hidden">
          <TabBar items={items.slice(0, 3)} area="app" />
        </div>
      )}
    </div>
  );
}
