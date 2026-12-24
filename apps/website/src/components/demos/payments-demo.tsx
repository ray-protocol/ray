import {
  ArrowLineUpIcon,
  ArrowsLeftRightIcon,
  CaretDownIcon,
  CaretUpDownIcon,
  KeyIcon,
  SquaresFourIcon,
  WalletIcon,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { useLayoutEffect, useRef, useState } from "react";
import { ChainIcon, Logo } from "#/components/brand";
import { OwnerAvatar } from "#/components/owner-avatar";
import { SidebarToggleIcon } from "#/components/sidebar-toggle-icon";
import { CHAINS, NEW_PAYMENTS, OLD_PAYMENTS } from "#/lib/content";
import type { Payment } from "#/lib/content";
import type { Act } from "#/stageshow/act";
import { Collapse } from "#/stageshow/motion/Collapse";
import { Count } from "#/stageshow/motion/Count";
import { Stage } from "#/stageshow/stage";
import { Window } from "#/stageshow/window";
import "./ray-look.css";
import "./payments-demo.css";

type Scene = { readonly arrived: number; readonly fresh: number };

const ALL: Scene = { arrived: NEW_PAYMENTS.length, fresh: -1 };

const OWNER = "GBRAQ7ZPXKJ4MLWZ2ZQ4N6T3YVXQ7GZK4SRL2X7DKNO3W5LJQ7ZP";

const NAV: ReadonlyArray<{ readonly label: string; readonly icon: Icon; readonly count?: number }> =
  [
    { label: "Overview", icon: SquaresFourIcon },
    { label: "Unified Wallets", icon: WalletIcon, count: 3 },
    { label: "Payments", icon: ArrowsLeftRightIcon },
    { label: "Withdraw", icon: ArrowLineUpIcon },
    { label: "API keys", icon: KeyIcon, count: 2 },
  ];

const shown = (arrived: number): ReadonlyArray<Payment> => [
  ...NEW_PAYMENTS.slice(NEW_PAYMENTS.length - arrived),
  ...OLD_PAYMENTS,
];

const totalOf = (arrived: number): number =>
  shown(arrived).reduce((total, payment) => total + payment.amount, 0);

async function script(act: Act<Scene>) {
  await act.wait(700);
  for (const index of NEW_PAYMENTS.map((_, i) => i)) {
    act.put({ arrived: index + 1, fresh: NEW_PAYMENTS.length - index - 1 });
    await act.wait(1100);
  }
  act.put({ fresh: -1 });
  await act.wait(400);
}

function Sidebar() {
  return (
    <div className="flex h-full flex-col bg-sidebar p-2 text-sidebar-foreground">
      <div className="flex h-12 items-center">
        <span className="flex h-9 w-full items-center gap-2 rounded-lg p-2">
          <Logo className="h-[18px] w-4 shrink-0" />
          <span className="text-sm font-medium tracking-tight">Ray</span>
        </span>
      </div>
      <div className="flex flex-col gap-0.5 py-2">
        {NAV.map(({ label, icon: NavIcon, count }) => (
          <div key={label}>
            <span
              className="flex h-8 items-center gap-2 rounded-lg p-2 text-[13px] data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground"
              data-active={label === "Payments" || undefined}
            >
              <NavIcon
                className="size-4 shrink-0"
                weight={label === "Payments" ? "fill" : "regular"}
              />
              {label}
              {count === undefined ? null : (
                <span className="ml-auto flex h-5 min-w-5 items-center justify-center px-1 font-normal text-muted-foreground tabular-nums">
                  {count}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
      <span className="mt-auto flex h-12 items-center gap-2 rounded-lg p-2 text-[13px]">
        <OwnerAvatar owner={OWNER} className="-mr-1 size-7!" />
        <span className="flex-1 truncate text-left font-mono text-xs">GBRA…Q7ZP</span>
        <CaretUpDownIcon className="size-4 text-muted-foreground" />
      </span>
    </div>
  );
}

function Filter({ children }: { readonly children: string }) {
  return (
    <span className="flex h-9 w-full items-center justify-between gap-1.5 rounded-lg bg-secondary py-2 pr-2 pl-3 text-[13px] sm:w-52">
      {children}
      <CaretDownIcon className="size-4 text-muted-foreground" />
    </span>
  );
}

function PaymentRow({ payment, fresh }: { readonly payment: Payment; readonly fresh: boolean }) {
  return (
    <div
      className="ap-row border-b border-border/70 data-fresh:bg-muted/60"
      data-fresh={fresh || undefined}
    >
      <span className="ap-cell flex flex-col pl-5 text-muted-foreground tabular-nums">
        {payment.when}
        <span className="ap-phone flex items-center gap-2 text-foreground">
          <ChainIcon chain={payment.chain} eager className="size-4 rounded" />
          {CHAINS[payment.chain].name}
        </span>
      </span>
      <span className="ap-cell ap-wide truncate">{payment.wallet}</span>
      <span className="ap-cell ap-wide flex items-center gap-2">
        <ChainIcon chain={payment.chain} eager className="size-4 rounded" />
        <span className="truncate">{CHAINS[payment.chain].name}</span>
      </span>
      <span className="ap-cell ap-wide ap-from font-mono text-xs text-muted-foreground">
        {payment.from}
      </span>
      <span className="ap-cell ap-amount text-right whitespace-nowrap tabular-nums">
        {payment.amount.toFixed(2)} <span className="text-muted-foreground">USDC</span>
      </span>
      <span className="ap-cell ap-wide ap-hash text-right font-mono text-xs text-muted-foreground">
        {payment.hash}
      </span>
    </div>
  );
}

const DESIGN_WIDTH = 1280;
const PHONE_BELOW = 640;

function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) {
      return;
    }
    const measure = () => setWidth(Math.round(element.clientWidth) || fallback);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fallback]);
  return [ref, width] as const;
}

export function PaymentsDemo() {
  const [ref, width] = useWidth(DESIGN_WIDTH);
  return (
    <div ref={ref}>
      <Stage<Scene>
        width={width}
        height={500}
        compact={{ below: PHONE_BELOW, width, height: 540 }}
        theme="dark"
        fidelity="realistic"
        initial={{ arrived: 0, fresh: -1 }}
        poster={ALL}
        play="once"
        script={script}
        className="ray-look rp"
      >
        {(scene, _rect, layout) => (
          <Window url="app.useray.xyz/payments" className="rp-win" nav>
            <div className="flex h-full bg-sidebar text-foreground">
              {layout === "compact" ? null : (
                <div className="rp-sidebar w-64 shrink-0">
                  <Sidebar />
                </div>
              )}
              <div className="ap-inset flex min-w-0 flex-1 flex-col bg-background">
                <div className="flex min-h-12 items-center py-1.5 pr-4 pl-3">
                  <span className="grid size-7 place-items-center text-foreground/70">
                    <SidebarToggleIcon className="size-4" />
                  </span>
                  <span className="text-lg/6 font-medium">Payments</span>
                </div>
                <div
                  className={
                    layout === "compact"
                      ? "flex flex-col gap-3 px-3 pt-2"
                      : "flex flex-col gap-4 px-10 pt-4"
                  }
                >
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Filter>All Unified Wallets</Filter>
                    <Filter>All chains</Filter>
                  </div>
                  <div className="overflow-hidden rounded-xl ring-1 ring-border">
                    <div className="ap-row h-10 border-b border-border/70 text-xs text-muted-foreground">
                      <span className="ap-cell pl-5">
                        <span className="ap-phone-label">Payment</span>
                        <span className="ap-wide-label">Time</span>
                      </span>
                      <span className="ap-cell ap-wide">Unified Wallet</span>
                      <span className="ap-cell ap-wide">Chain</span>
                      <span className="ap-cell ap-wide ap-from">From</span>
                      <span className="ap-cell ap-amount text-right">Amount</span>
                      <span className="ap-cell ap-wide ap-hash text-right">Transaction</span>
                    </div>
                    {NEW_PAYMENTS.map((payment, index) => (
                      <Collapse
                        key={payment.id}
                        open={index >= NEW_PAYMENTS.length - scene.arrived}
                        reveal="drop"
                      >
                        <PaymentRow payment={payment} fresh={scene.fresh === index} />
                      </Collapse>
                    ))}
                    {OLD_PAYMENTS.map((payment) => (
                      <PaymentRow key={payment.id} payment={payment} fresh={false} />
                    ))}
                    <div className="flex items-center justify-between gap-3 px-5 py-3 text-[13px] text-muted-foreground">
                      <span>
                        <Count
                          value={shown(scene.arrived).length}
                          format={(n) => String(Math.round(n))}
                        />{" "}
                        payments
                      </span>
                      <span className="flex gap-1 font-medium text-foreground tabular-nums">
                        <Count value={totalOf(scene.arrived)} format={(n) => n.toFixed(2)} /> USDC
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Window>
        )}
      </Stage>
    </div>
  );
}
