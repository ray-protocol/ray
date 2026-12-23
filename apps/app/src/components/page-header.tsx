import { use } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { PageBarContext } from "@/components/shell/page-bar";

type PageHeaderProps = {
  readonly title: string;
  readonly description?: string;
  readonly actions?: ReactNode;
};

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  const slot = use(PageBarContext);
  return (
    <>
      {slot === null ? (
        <h1 className="sr-only">{title}</h1>
      ) : (
        createPortal(
          <>
            <h1 className="min-w-0 truncate text-lg/6 font-medium">{title}</h1>
            {actions}
          </>,
          slot,
        )
      )}
      {description === undefined ? null : (
        <p className="max-w-2xl text-[13px] text-pretty text-muted-foreground">{description}</p>
      )}
    </>
  );
}
