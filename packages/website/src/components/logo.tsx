import logomark from "../../../../assets/logomark.svg";
import { cn } from "@/lib/utils";

type LogoProps = { readonly className?: string };

export function Logo({ className }: LogoProps) {
  return <img src={logomark} alt="" className={cn("invert dark:invert-0", className)} />;
}
