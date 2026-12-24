import type { ReactNode } from "react";
import { buttonVariants } from "#/components/ui/button";
import { cn } from "#/lib/utils";

type LinkButtonProps = {
  readonly href: string;
  readonly children: ReactNode;
  readonly className?: string;
  readonly variant?: "default" | "outline" | "link";
  readonly size?: "default" | "lg";
};

export function LinkButton({
  href,
  children,
  className,
  variant = "default",
  size = "default",
}: LinkButtonProps) {
  return (
    <a
      href={href}
      className={cn(
        buttonVariants({ variant, size }),
        "btn",
        variant === "outline" && "border-border bg-card hover:bg-[#222]",
        className,
      )}
    >
      {children}
    </a>
  );
}
