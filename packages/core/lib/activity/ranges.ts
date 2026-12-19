export type BlockRange = { readonly fromBlock: number; readonly toBlock: number };

export const REREAD_BLOCKS = 64;

export type RangePlan = {
  readonly firstBlock: number;
  readonly scannedTo: number | undefined;
  readonly head: number;
  readonly maxBlockRange: number;
  readonly maxRanges: number;
};

export function rangesToRead({
  firstBlock,
  scannedTo,
  head,
  maxBlockRange,
  maxRanges,
}: RangePlan): ReadonlyArray<BlockRange> {
  const fromBlock =
    scannedTo === undefined ? firstBlock : Math.max(firstBlock, scannedTo + 1 - REREAD_BLOCKS);
  if (fromBlock > head) {
    return [];
  }
  const count = Math.min(maxRanges, Math.ceil((head - fromBlock + 1) / maxBlockRange));
  return Array.from({ length: count }, (_, index) => ({
    fromBlock: fromBlock + index * maxBlockRange,
    toBlock: Math.min(head, fromBlock + (index + 1) * maxBlockRange - 1),
  }));
}
