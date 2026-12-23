import {
  ArrowLineUpIcon,
  ArrowsLeftRightIcon,
  ArrowUpRightIcon,
  CaretUpDownIcon,
  CopyIcon,
  KeyIcon,
  SignOutIcon,
  SquaresFourIcon,
  WalletIcon,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { OwnerAvatar } from "@/components/brand/owner-avatar";
import { COPY_BLOCKED } from "@/components/copy-button";
import { Logo } from "@/components/logo";
import { Badge } from "@/components/ui/badge";
import { useThemeState } from "@/components/theme-provider";
import { ThemeMenu } from "@/components/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { shortAddress } from "@/lib/snippet";
import type { OwnerData } from "@/lib/use-owner-data";
import type { View } from "@/lib/view";

type AppSidebarProps = {
  readonly owner: string;
  readonly view: View;
  readonly data: Pick<OwnerData, "wallets" | "apiKeys">;
  readonly onSignOut: () => void;
};

type Destination = {
  readonly label: string;
  readonly to: "/" | "/wallets" | "/payments" | "/withdraw" | "/api-keys";
  readonly icon: Icon;
  readonly active: (view: View) => boolean;
  readonly count?: (data: AppSidebarProps["data"]) => number;
};

const DESTINATIONS: ReadonlyArray<Destination> = [
  { label: "Overview", to: "/", icon: SquaresFourIcon, active: (view) => view.view === "overview" },
  {
    label: "Unified Wallets",
    to: "/wallets",
    icon: WalletIcon,
    active: (view) => view.view === "wallets" || view.view === "wallet",
    count: (data) => data.wallets.items.length,
  },
  {
    label: "Payments",
    to: "/payments",
    icon: ArrowsLeftRightIcon,
    active: (view) => view.view === "payments",
  },
  {
    label: "Withdraw",
    to: "/withdraw",
    icon: ArrowLineUpIcon,
    active: (view) => view.view === "withdraw",
  },
  {
    label: "API keys",
    to: "/api-keys",
    icon: KeyIcon,
    active: (view) => view.view === "api-keys",
    count: (data) => data.apiKeys.items.length,
  },
];

const STELLAR_EXPERT = `${STELLAR_TESTNET.explorer}/account/`;

export function AppSidebar({ owner, view, data, onSignOut }: AppSidebarProps) {
  const { choice, choose } = useThemeState();

  const copyOwner = async () => {
    const copied = await navigator.clipboard.writeText(owner).then(
      () => true,
      () => false,
    );
    if (copied) {
      toast.success("Stellar address copied");
      return;
    }
    toast.error(COPY_BLOCKED);
  };

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="h-12 justify-center px-0 py-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="h-9" render={<Link to="/" />}>
              <Logo className="h-[18px] w-4 shrink-0 object-contain object-left" />
              <span className="text-sm font-medium tracking-tight">Ray</span>
              <Badge variant="secondary" className="ml-auto">
                Testnet
              </Badge>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="px-0">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {DESTINATIONS.map(({ label, to, icon: DestinationIcon, active, count }) => {
                const isActive = active(view);
                return (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton
                      tooltip={label}
                      isActive={isActive}
                      render={<Link to={to} />}
                    >
                      <DestinationIcon weight={isActive ? "fill" : "regular"} />
                      <span>{label}</span>
                    </SidebarMenuButton>
                    {count === undefined ? null : (
                      <SidebarMenuBadge className="font-normal text-muted-foreground">
                        {String(count(data))}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="px-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton size="lg" className="data-popup-open:bg-sidebar-accent" />
                }
              >
                <OwnerAvatar owner={owner} className="-mr-1 size-7!" />
                <span className="flex-1 truncate text-left font-mono text-xs">
                  {shortAddress(owner)}
                </span>
                <CaretUpDownIcon className="ml-auto text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="min-w-56">
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => void copyOwner()}>
                    <CopyIcon />
                    Copy Stellar address
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    render={
                      <a href={`${STELLAR_EXPERT}${owner}`} target="_blank" rel="noreferrer" />
                    }
                  >
                    <ArrowUpRightIcon />
                    Open in Stellar Expert
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <ThemeMenu choice={choice} onChoose={choose} />
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={onSignOut}>
                    <SignOutIcon />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
