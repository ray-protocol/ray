type SidebarToggleIconProps = { readonly className?: string };

export function SidebarToggleIcon({ className }: SidebarToggleIconProps) {
  return (
    <svg
      viewBox="0 0 256 256"
      fill="none"
      stroke="currentColor"
      strokeWidth={16}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="32" y="48" width="192" height="160" rx="36" />
      <path d="M96 48v160" />
    </svg>
  );
}
