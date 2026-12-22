import type { ReactNode } from "react";

type PageHeaderProps = {
  readonly title: string;
  readonly description?: string;
  readonly actions?: ReactNode;
};

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 max-w-2xl flex-col gap-1.5">
        <h1 className="text-2xl [overflow-wrap:anywhere]">{title}</h1>
        {description === undefined ? null : (
          <p className="text-sm text-pretty text-muted-foreground">{description}</p>
        )}
      </div>
      {actions}
    </div>
  );
}
