import type { ReactNode } from "react";

function Scene({ children }: { readonly children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 320 150"
      aria-hidden="true"
      className="h-full w-full text-foreground"
      fill="none"
    >
      {children}
    </svg>
  );
}

const SOFT = "var(--border)";
const DASH = "var(--muted-foreground)";
const FACE = "var(--card)";
const INK = "var(--foreground)";

export function WalletScene() {
  return (
    <Scene>
      <rect x="86" y="30" width="148" height="92" rx="14" stroke={SOFT} strokeDasharray="4 5" />
      <rect x="100" y="42" width="120" height="92" rx="12" fill={FACE} stroke={SOFT} />
      <rect x="116" y="60" width="56" height="7" rx="3.5" fill={SOFT} />
      <rect x="116" y="76" width="88" height="7" rx="3.5" fill={SOFT} />
      <rect x="116" y="96" width="40" height="7" rx="3.5" fill={SOFT} />
      <circle cx="198" cy="64" r="11" fill={INK} />
      <path d="M198 59v10M193 64h10" stroke={FACE} strokeWidth="2" strokeLinecap="round" />
    </Scene>
  );
}

export function KeyScene() {
  return (
    <Scene>
      <rect x="62" y="48" width="196" height="54" rx="14" fill={FACE} stroke={SOFT} />
      <circle cx="94" cy="75" r="11" fill={INK} />
      <circle cx="94" cy="75" r="4" fill={FACE} />
      <rect x="116" y="68" width="58" height="14" rx="7" fill={SOFT} />
      <circle cx="186" cy="75" r="3" fill={SOFT} />
      <circle cx="198" cy="75" r="3" fill={SOFT} />
      <circle cx="210" cy="75" r="3" fill={SOFT} />
      <circle cx="222" cy="75" r="3" fill={INK} />
      <circle cx="234" cy="75" r="3" fill={INK} />
      <path d="M62 120h196" stroke={SOFT} strokeDasharray="4 5" />
    </Scene>
  );
}

export function PaymentScene() {
  return (
    <Scene>
      <rect x="76" y="26" width="168" height="98" rx="14" fill={FACE} stroke={SOFT} />
      <circle cx="94" cy="42" r="3" fill={SOFT} />
      <circle cx="106" cy="42" r="3" fill={SOFT} />
      <circle cx="118" cy="42" r="3" fill={SOFT} />
      <path d="M76 56h168" stroke={SOFT} />
      <rect x="94" y="70" width="64" height="7" rx="3.5" fill={SOFT} />
      <rect x="94" y="86" width="96" height="7" rx="3.5" fill={SOFT} />
      <rect x="94" y="102" width="48" height="7" rx="3.5" fill={SOFT} />
      <circle cx="214" cy="92" r="18" fill={INK} />
      <path
        d="M214 83v18M208.5 88.5c0-2 2.4-3.5 5.5-3.5s5.5 1.5 5.5 3.5-2.4 3-5.5 3.5-5.5 1.500-5.500 3.500 2.400 3.500 5.500 3.500 5.500-1.500 5.500-3.500"
        stroke={FACE}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Scene>
  );
}

export function WithdrawScene() {
  return (
    <Scene>
      <rect
        x="92"
        y="46"
        width="136"
        height="76"
        rx="14"
        stroke={DASH}
        strokeOpacity="0.45"
        strokeDasharray="4 5"
      />
      <rect x="104" y="58" width="112" height="76" rx="12" fill={FACE} stroke={SOFT} />
      <rect x="120" y="100" width="48" height="7" rx="3.5" fill={SOFT} />
      <rect x="120" y="114" width="72" height="7" rx="3.5" fill={SOFT} />
      <circle cx="160" cy="46" r="18" fill={INK} />
      <path
        d="M160 54V38M153 45l7-7 7 7"
        stroke={FACE}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Scene>
  );
}
