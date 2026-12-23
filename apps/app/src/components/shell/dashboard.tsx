import { CaretRightIcon } from "@phosphor-icons/react";
import { Link, useLocation } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactNode } from "react";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { PageBarContext } from "@/components/shell/page-bar";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import type { OwnerData } from "@/lib/use-owner-data";
import { useView } from "@/lib/view";

type DashboardShellProps = {
  readonly owner: string;
  readonly data: OwnerData;
  readonly onSignOut: () => void;
  readonly children: ReactNode;
};

export function DashboardShell({ owner, data, onSignOut, children }: DashboardShellProps) {
  const view = useView();
  const pathname = useLocation({ select: (location) => location.pathname });
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  return (
    <SidebarProvider>
      <AppSidebar owner={owner} view={view} data={data} onSignOut={onSignOut} />
      <SidebarInset className="md:h-[calc(100svh-1rem)] md:overflow-y-auto">
        <header className="sticky top-0 z-10 bg-background/90 backdrop-blur">
          <SidebarTrigger className="absolute top-1/2 left-3 -translate-y-1/2 pointer-coarse:size-11" />
          <div className="mx-auto flex min-h-12 w-full max-w-[1040px] items-center gap-2 py-1.5 pr-4 pl-14 sm:px-10">
            {view.view === "wallet" ? (
              <nav aria-label="Breadcrumb" className="flex shrink-0 items-center gap-2 text-base/6">
                <Link
                  to="/wallets"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Unified Wallets
                </Link>
                <CaretRightIcon className="size-3 text-muted-foreground" />
              </nav>
            ) : null}
            <div
              ref={setSlot}
              className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2"
            />
          </div>
        </header>
        <PageBarContext value={slot}>
          <div
            key={pathname}
            className="mx-auto flex w-full max-w-[1040px] flex-col px-6 pt-4 pb-24 sm:px-10"
          >
            {children}
          </div>
        </PageBarContext>
      </SidebarInset>
    </SidebarProvider>
  );
}
