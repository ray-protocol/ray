import {
  ArrowUpFromLineIcon,
  ChevronsUpDownIcon,
  CopyIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  LayoutGridIcon,
  LogOutIcon,
  ReceiptTextIcon,
  WalletCardsIcon,
} from "lucide-react";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { StellarIcon } from "@/components/brand/marks";
import { Logo } from "@/components/logo";
import { COPY_BLOCKED } from "@/components/copy-button";
import { useThemeState } from "@/components/theme-provider";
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

const STELLAR_EXPERT = `${STELLAR_TESTNET.explorer}/account/`;

export function AppSidebar({ owner, view, data, onSignOut }: AppSidebarProps) {
  const { choice, choose } = useThemeState();
  const walletCount = String(data.wallets.items.length);
  const keyCount = String(data.apiKeys.items.length);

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
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link to="/" />}>
              <Logo className="h-5 w-4 shrink-0 object-contain object-left" />
              <div className="grid flex-1 text-left leading-tight">
                <span className="text-sm font-medium">Ray</span>
                <span className="text-xs text-muted-foreground">Testnet</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="Overview"
                  isActive={view.view === "overview"}
                  render={<Link to="/" />}
                >
                  <LayoutGridIcon />
                  <span>Overview</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="Unified Wallets"
                  isActive={view.view === "wallets" || view.view === "wallet"}
                  render={<Link to="/wallets" />}
                >
                  <WalletCardsIcon />
                  <span>Unified Wallets</span>
                </SidebarMenuButton>
                <SidebarMenuBadge>{walletCount}</SidebarMenuBadge>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="Payments"
                  isActive={view.view === "payments"}
                  render={<Link to="/payments" />}
                >
                  <ReceiptTextIcon />
                  <span>Payments</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="Withdraw"
                  isActive={view.view === "withdraw"}
                  render={<Link to="/withdraw" />}
                >
                  <ArrowUpFromLineIcon />
                  <span>Withdraw</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="API keys"
                  isActive={view.view === "api-keys"}
                  render={<Link to="/api-keys" />}
                >
                  <KeyRoundIcon />
                  <span>API keys</span>
                </SidebarMenuButton>
                <SidebarMenuBadge>{keyCount}</SidebarMenuBadge>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="pb-1 group-data-[collapsible=icon]:hidden">
          <ThemeToggle choice={choice} onChoose={choose} />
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
                    <StellarIcon className="size-4" />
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
                    Open in Stellar Expert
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
