import { Fragment } from "react";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { ApiKeys } from "@/components/views/api-keys";
import { Overview } from "@/components/views/overview";
import { WalletDetail } from "@/components/views/wallet-detail";
import { Wallets } from "@/components/views/wallets";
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
import type { Route } from "@/lib/route";
import { hrefOf, useRoute } from "@/lib/route";
import type { Session } from "@/lib/session";
import type { ThemeChoice } from "@/lib/theme";
import { useOwnerData } from "@/lib/use-owner-data";
import type { OwnerData } from "@/lib/use-owner-data";

type DashboardProps = {
  readonly session: Session;
  readonly onSignOut: (reason: string | undefined) => void;
  readonly themeChoice: ThemeChoice;
  readonly onChooseTheme: (choice: ThemeChoice) => void;
};

type Crumb = { readonly label: string; readonly route?: Route };

function crumbsOf(route: Route): ReadonlyArray<Crumb> {
  switch (route.view) {
    case "overview":
      return [{ label: "Overview" }];
    case "wallets":
      return [{ label: "Unified Wallets" }];
    case "wallet":
      return [
        { label: "Unified Wallets", route: { view: "wallets" } },
        { label: `Wallet ${route.index}` },
      ];
    case "api-keys":
      return [{ label: "API keys" }];
    default: {
      const unreachable: never = route;
      return unreachable;
    }
  }
}

const openWallet = (index: number) => {
  window.location.hash = hrefOf({ view: "wallet", index });
};

function View({
  route,
  owner,
  data,
}: {
  readonly route: Route;
  readonly owner: string;
  readonly data: OwnerData;
}) {
  switch (route.view) {
    case "overview":
      return <Overview owner={owner} data={data} onWalletCreated={openWallet} />;
    case "wallets":
      return <Wallets data={data} onWalletCreated={openWallet} />;
    case "wallet":
      return <WalletDetail index={route.index} data={data} />;
    case "api-keys":
      return <ApiKeys data={data} />;
    default: {
      const unreachable: never = route;
      return unreachable;
    }
  }
}

export function Dashboard({ session, onSignOut, themeChoice, onChooseTheme }: DashboardProps) {
  const route = useRoute();
  const data = useOwnerData(session.token, onSignOut);
  const crumbs = crumbsOf(route);

  return (
    <SidebarProvider>
      <AppSidebar
        owner={session.owner}
        route={route}
        data={data}
        onSignOut={() => onSignOut(undefined)}
        themeChoice={themeChoice}
        onChooseTheme={onChooseTheme}
      />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1 pointer-coarse:size-11" />
          <Separator
            orientation="vertical"
            className="mr-2 data-vertical:h-4 data-vertical:self-center"
          />
          <Breadcrumb>
            <BreadcrumbList>
              {crumbs.map((crumb, index) => (
                <Fragment key={crumb.label}>
                  {index > 0 ? <BreadcrumbSeparator /> : null}
                  <BreadcrumbItem>
                    {crumb.route === undefined ? (
                      <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink render={<a href={hrefOf(crumb.route)} />}>
                        {crumb.label}
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        </header>
        <div
          key={hrefOf(route)}
          className="enter mx-auto flex w-full max-w-6xl flex-col px-4 py-8 sm:px-8"
        >
          <View route={route} owner={session.owner} data={data} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
