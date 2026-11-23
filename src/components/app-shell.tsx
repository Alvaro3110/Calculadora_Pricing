"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  Building2,
  Calculator,
  Database,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

import oracleTables from "@/data/oracle-tables.json";
import { APP_BRAND_NAME, UI_VISIBILITY } from "@/lib/ui-visibility";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type NavItem = {
  href: string;
  label: string;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  hidden?: boolean;
};

const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/",
    label: "Simulador",
    title: "Simulador Individual",
    subtitle: "INPUT · RESULTADO · FLUXO",
    icon: Calculator,
  },
  {
    href: "/portfolio",
    label: "Portfólio",
    title: "Portfólio Multi-Operação",
    subtitle: "Consolidação Ponderada por RWA",
    icon: Briefcase,
    hidden: !UI_VISIBILITY.showPortfolio,
  },
  {
    href: "/relacionamento",
    label: "Relacionamento",
    title: "Visão Relacionamento",
    subtitle: "Carteira Vigente + Impacto Marginal",
    icon: Users,
  },
  {
    href: "/auditoria",
    label: "Auditoria",
    title: "Auditoria & Oracle",
    subtitle: "Parâmetros Excel & Golden Master",
    icon: ShieldCheck,
    hidden: !UI_VISIBILITY.showAudit,
  },
];

const SEGMENT_COUNT = Object.keys(oracleTables.segments).length;
const COE_PCT = (oracleTables.constants.coe_annual * 100)
  .toFixed(2)
  .replace(".", ",");
const CAP_REG_PCT = (oracleTables.constants.capital_reg_pct * 100)
  .toFixed(2)
  .replace(".", ",");

function resolveActiveRoute(pathname: string): NavItem {
  if (pathname === "/") {
    return NAV_ITEMS[0];
  }
  const match = NAV_ITEMS.find(
    (item) => item.href !== "/" && pathname.startsWith(item.href)
  );
  return match ?? NAV_ITEMS[0];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const activeRoute = resolveActiveRoute(pathname);

  return (
    <SidebarProvider defaultOpen>
      <Sidebar variant="sidebar" collapsible="icon">
        <SidebarHeader className="h-14 justify-center border-b border-sidebar-border px-3 group-data-[collapsible=icon]:px-2">
          <Link
            href="/"
            className="flex items-center gap-2.5 overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:justify-center"
          >
            <div className="hidden size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground shadow-xs group-data-[collapsible=icon]:flex">
              <Building2 className="size-4" />
            </div>
            <div className="flex min-w-0 flex-col gap-0.5 group-data-[collapsible=icon]:hidden">
              <Image
                src="/bradesco-logo.svg"
                alt="Bradesco"
                width={96}
                height={18}
                unoptimized
                className="h-[18px] w-auto dark:hidden"
              />
              <Image
                src="/bradesco-logo-white.svg"
                alt="Bradesco"
                width={96}
                height={18}
                unoptimized
                className="hidden h-[18px] w-auto dark:block"
              />
              <span className="truncate text-[11px] font-medium tracking-wide text-sidebar-foreground/75">
                {APP_BRAND_NAME}
              </span>
            </div>
          </Link>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Mesa de Crédito &amp; Pricing</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {NAV_ITEMS.filter((item) => !item.hidden).map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);

                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={isActive}
                        tooltip={item.title}
                        className="data-active:border-l-2 data-active:border-l-[#CC092F] data-active:font-semibold"
                        render={<Link href={item.href} />}
                      >
                        <Icon />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        {UI_VISIBILITY.showRegulatoryBaseCard && (
          <>
        <SidebarSeparator />

        <SidebarFooter className="p-3 group-data-[collapsible=icon]:hidden">
          <div className="flex flex-col gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-sidebar-foreground">
                <Database className="size-3.5 text-sidebar-primary" />
                Base Regulatória
              </span>
              <span className="font-mono text-[10px] text-sidebar-foreground/65">
                V20250507
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] tabular-nums">
              <div className="rounded bg-sidebar px-1.5 py-1">
                <div className="text-[9px] text-sidebar-foreground/55 uppercase">
                  CoE
                </div>
                <div className="font-medium text-sidebar-foreground">
                  {COE_PCT}%
                </div>
              </div>
              <div className="rounded bg-sidebar px-1.5 py-1">
                <div className="text-[9px] text-sidebar-foreground/55 uppercase">
                  Cap. Reg.
                </div>
                <div className="font-medium text-sidebar-foreground">
                  {CAP_REG_PCT}%
                </div>
              </div>
            </div>
            <div className="text-[10px] text-sidebar-foreground/60">
              Basileia III · IRB / STD · SA-CCR · IFRS 9
            </div>
          </div>
        </SidebarFooter>
          </>
        )}

        <SidebarRail />
      </Sidebar>

      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-t-2 border-b border-t-[#CC092F] border-b-border bg-card/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/85">
          <div className="flex min-w-0 items-center gap-2.5">
            <SidebarTrigger
              className="-ml-1"
              aria-label="Alternar navegação lateral"
            />
            <Separator orientation="vertical" className="h-4" />
            <Link
              href="/"
              aria-label={`Bradesco — ${APP_BRAND_NAME}`}
              className="hidden shrink-0 items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex"
            >
              <Image
                src="/bradesco-logo.svg"
                alt="Bradesco"
                width={108}
                height={20}
                unoptimized
                className="h-4 w-auto dark:hidden"
              />
              <Image
                src="/bradesco-logo-white.svg"
                alt="Bradesco"
                width={108}
                height={20}
                unoptimized
                className="hidden h-4 w-auto dark:block"
              />
            </Link>
            <Separator
              orientation="vertical"
              className="hidden h-4 sm:block"
            />
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 items-center gap-2 text-sm"
            >
              <span className="hidden text-xs font-semibold tracking-tight text-foreground/80 md:inline">
                {APP_BRAND_NAME}
              </span>
              <span
                aria-hidden="true"
                className="hidden text-xs text-muted-foreground/50 md:inline"
              >
                /
              </span>
              <span className="truncate font-semibold tracking-tight text-foreground">
                {activeRoute.title}
              </span>
              <Badge
                variant="secondary"
                className="hidden font-mono text-[10px] font-normal text-muted-foreground lg:inline-flex"
              >
                {activeRoute.subtitle}
              </Badge>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    tabIndex={0}
                    className="inline-flex rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                }
              >
                <Badge
                  variant="outline"
                  className="gap-1.5 font-mono text-[11px] font-normal tabular-nums"
                >
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-emerald-500"
                  />
                  <span>Oracle Sincronizado</span>
                  <span className="hidden text-muted-foreground md:inline">
                    {UI_VISIBILITY.corporateOnly
                      ? "· Corporate"
                      : `· ${SEGMENT_COUNT} seg.`}
                  </span>
                </Badge>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end">
                <div className="flex flex-col gap-0.5 font-mono text-[11px] tabular-nums">
                  <span className="font-sans font-medium">
                    Ground-Truth Excel Ativo
                  </span>
                  <span>CalcRent_Corporate_V20250507_1600</span>
                  <span>
                    CoE {COE_PCT}% · Cap. Reg. {CAP_REG_PCT}% · Tolerância 1e-6
                  </span>
                </div>
              </TooltipContent>
            </Tooltip>

            <Separator orientation="vertical" className="h-4" />
            <ThemeToggle />
          </div>
        </header>

        <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
