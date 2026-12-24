import { cn } from "#/lib/utils";

const GRID = 16;

const BAYER: ReadonlyArray<ReadonlyArray<number>> = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];

const hashOf = (text: string): number =>
  text
    .split("")
    .reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16_777_619) >>> 0, 2_166_136_261);

type Cell = { readonly x: number; readonly y: number };

const cellsOf = (hash: number): ReadonlyArray<Cell> => {
  const lightX = GRID * (0.25 + ((hash % 5) / 5) * 0.5);
  const lightY = GRID * (0.2 + (((hash >>> 4) % 5) / 5) * 0.4);
  const reach = GRID * 1.15;
  return Array.from({ length: GRID * GRID }, (_, index) => ({
    x: index % GRID,
    y: Math.floor(index / GRID),
  })).filter(({ x, y }) => {
    const distance = Math.hypot(x + 0.5 - lightX, y + 0.5 - lightY);
    const level = Math.max(0, 1 - distance / reach) ** 1.4 * 64;
    return level > (BAYER[y % 8]?.[x % 8] ?? 0);
  });
};

type OwnerAvatarProps = { readonly owner: string; readonly className?: string };

export function OwnerAvatar({ owner, className }: OwnerAvatarProps) {
  const hash = hashOf(owner);
  const base = "oklch(0.32 0 0)";
  const light = "oklch(0.9 0 0)";
  return (
    <svg
      viewBox={`0 0 ${GRID} ${GRID}`}
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={cn("size-8 shrink-0 rounded-full", className)}
    >
      <rect width={GRID} height={GRID} fill={base} />
      {cellsOf(hash).map(({ x, y }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={light} />
      ))}
    </svg>
  );
}
