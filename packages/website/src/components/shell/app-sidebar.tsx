import {
  ChevronsUpDownIcon,
  CopyIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  LayoutGridIcon,
  LogOutIcon,
  WalletCardsIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import type { Route } from "@/lib/route";
import type { ThemeChoice } from "@/lib/theme";
import { hrefOf } from "@/lib/route";
import { shortAddress } from "@/lib/snippet";
import type { OwnerData } from "@/lib/use-owner-data";

type AppSidebarProps = {
  readonly owner: string;
  readonly route: Route;
  readonly data: Pick<OwnerData, "wallets" | "apiKeys">;
  readonly onSignOut: () => void;
  readonly themeChoice: ThemeChoice;
  readonly onChooseTheme: (choice: ThemeChoice) => void;
};

const STELLAR_EXPERT = "https://stellar.expert/explorer/testnet/account/";

export function AppSidebar({
  owner,
  route,
  data,
  onSignOut,
  themeChoice,
  onChooseTheme,
}: AppSidebarProps) {
  const walletCount =
    data.wallets.status === "ready"
      ? `${data.wallets.value.items.length}/${data.wallets.value.limit}`
      : undefined;
  const keyCount =
    data.apiKeys.status === "ready" ? String(data.apiKeys.value.items.length) : undefined;

  const copyOwner = async () => {
    const copied = await navigator.clipboard.writeText(owner).then(
      () => true,
      () => false,
    );
    if (copied) {
      toast.success("Your G… address is copied");
    }
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<a href={hrefOf({ view: "overview" })} />}>
              <Logo className="h-4 w-12 shrink-0 object-contain object-left group-data-[collapsible=icon]:w-8" />
              <div className="grid flex-1 text-left leading-tight">
                <span className="text-sm font-medium">Ray</span>
                <span className="text-xs text-muted-foreground">Stellar testnet</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Set up</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="Overview"
                  isActive={route.view === "overview"}
                  render={<a href={hrefOf({ view: "overview" })} />}
                >
                  <LayoutGridIcon />
                  <span>Overview</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="Unified Wallets"
                  isActive={route.view === "wallets" || route.view === "wallet"}
                  render={<a href={hrefOf({ view: "wallets" })} />}
                >
                  <WalletCardsIcon />
                  <span>Unified Wallets</span>
                </SidebarMenuButton>
                {walletCount === undefined ? null : (
                  <SidebarMenuBadge>{walletCount}</SidebarMenuBadge>
                )}
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="API keys"
                  isActive={route.view === "api-keys"}
                  render={<a href={hrefOf({ view: "api-keys" })} />}
                >
                  <KeyRoundIcon />
                  <span>API keys</span>
                </SidebarMenuButton>
                {keyCount === undefined ? null : <SidebarMenuBadge>{keyCount}</SidebarMenuBadge>}
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="px-2 pb-1 group-data-[collapsible=icon]:hidden">
          <ThemeToggle choice={themeChoice} onChoose={onChooseTheme} />
        </div>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton size="lg" className="data-popup-open:bg-sidebar-accent" />
                }
              >
                <Avatar className="size-8">
                  <AvatarFallback className="bg-primary text-primary-foreground">
                    {owner.slice(1, 3)}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="font-mono text-xs">{shortAddress(owner)}</span>
                  <span className="text-xs text-muted-foreground">Owner</span>
                </div>
                <ChevronsUpDownIcon className="ml-auto" />
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="min-w-60">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-mono text-xs break-all">
                    {owner}
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => void copyOwner()}>
                    <CopyIcon />
                    Copy the G… address
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    render={
                      <a href={`${STELLAR_EXPERT}${owner}`} target="_blank" rel="noreferrer" />
                    }
                  >
                    <ExternalLinkIcon />
                    See it on Stellar Expert
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={onSignOut}>
                    <LogOutIcon />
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
