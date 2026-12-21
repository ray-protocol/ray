import Logomark from "@/assets/logomark.svg?react";
import { cn } from "@/lib/utils";

type LogoProps = { readonly className?: string };

export function Logo({ className }: LogoProps) {
  return <Logomark aria-hidden="true" className={cn("text-foreground", className)} />;
}
