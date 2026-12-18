type RayMarkProps = { readonly className?: string };

export function RayMark({ className }: RayMarkProps) {
  return (
    <svg viewBox="0 0 192 64" fill="none" aria-hidden="true" className={className}>
      <path
        d="M174.604 4.19868L174.606 4.19577L185.622 4.46383L178.664 14.9066L168.808 29.5481L192 64L157.212 29.5481L167.875 14.0063L0 0L174.604 4.19868Z"
        fill="currentColor"
      />
    </svg>
  );
}
