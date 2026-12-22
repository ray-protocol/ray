import { Link, useLocation } from "@tanstack/react-router";
import { Fragment } from "react";
import type { ReactNode } from "react";
import { AppSidebar } from "@/components/shell/app-sidebar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import type { OwnerData } from "@/lib/use-owner-data";
import { useView } from "@/lib/view";
import type { View } from "@/lib/view";

type DashboardShellProps = {
  readonly owner: string;
  readonly data: OwnerData;
  readonly onSignOut: () => void;
  readonly children: ReactNode;
};

type Crumb = { readonly label: string; readonly to?: "/wallets" };

function crumbsOf(view: View, wallets: ReadonlyArray<UnifiedWallet>): ReadonlyArray<Crumb> {
  switch (view.view) {
    case "overview":
      return [{ label: "Overview" }];
    case "wallets":
      return [{ label: "Unified Wallets" }];
    case "wallet":
      return [
        { label: "Unified Wallets", to: "/wallets" },
        {
          label:
            wallets.find((wallet) => wallet.index === view.index)?.name ?? "No such Unified Wallet",
        },
      ];
    case "payments":
      return [{ label: "Payments" }];
    case "withdraw":
      return [{ label: "Withdraw" }];
    case "api-keys":
      return [{ label: "API keys" }];
    default: {
      const unreachable: never = view;
      return unreachable;
    }
  }
}

export function DashboardShell({ owner, data, onSignOut, children }: DashboardShellProps) {
  const view = useView();
  const pathname = useLocation({ select: (location) => location.pathname });
  const crumbs = crumbsOf(view, data.wallets.items);

  return (
    <SidebarProvider>
      <AppSidebar owner={owner} view={view} data={data} onSignOut={onSignOut} />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1 pointer-coarse:size-11" />
          <Separator
            orientation="vertical"
            className="mr-2 data-vertical:h-4 data-vertical:self-center"
          />
          <Breadcrumb className="min-w-0">
            <BreadcrumbList className="flex-nowrap">
              {crumbs.map((crumb, index) => (
                <Fragment key={crumb.label}>
                  {index > 0 ? <BreadcrumbSeparator className="shrink-0" /> : null}
                  <BreadcrumbItem className={crumb.to === undefined ? "min-w-0" : "shrink-0"}>
                    {crumb.to === undefined ? (
                      <BreadcrumbPage className="truncate" title={crumb.label}>
                        {crumb.label}
                      </BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink render={<Link to={crumb.to} />}>{crumb.label}</BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        </header>
        <div
          key={pathname}
          className="enter mx-auto flex w-full max-w-6xl flex-col px-4 py-8 sm:px-8"
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
