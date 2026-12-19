export type BlockRange = { readonly fromBlock: number; readonly toBlock: number };

export type ScanState = {
  readonly readTo: number;
  readonly unread: ReadonlyArray<BlockRange>;
};

export type ReadLimits = {
  readonly firstBlock: number;
  readonly maxBlockRange: number;
  readonly maxRanges: number;
};

const REREAD_BLOCKS = 64;

const isEmpty = (range: BlockRange) => range.fromBlock > range.toBlock;

function gapsToRead(
  state: ScanState | undefined,
  head: number,
  firstBlock: number,
): ReadonlyArray<BlockRange> {
  const newest = {
    fromBlock: Math.max(firstBlock, (state?.readTo ?? firstBlock) + 1 - REREAD_BLOCKS),
    toBlock: head,
  };
  return [newest, ...(state?.unread ?? [])].filter((gap) => !isEmpty(gap));
}

function newestFirst(
  gap: BlockRange,
  maxBlockRange: number,
  maxRanges: number,
): ReadonlyArray<BlockRange> {
  const count = Math.ceil((gap.toBlock - gap.fromBlock + 1) / maxBlockRange);
  return Array.from({ length: Math.min(count, maxRanges) }, (_, index) => {
    const toBlock = gap.toBlock - index * maxBlockRange;
    return { fromBlock: Math.max(gap.fromBlock, toBlock - maxBlockRange + 1), toBlock };
  });
}

export function rangesToRead(
  state: ScanState | undefined,
  head: number,
  { firstBlock, maxBlockRange, maxRanges }: ReadLimits,
): ReadonlyArray<BlockRange> {
  return gapsToRead(state, head, firstBlock)
    .flatMap((gap) => newestFirst(gap, maxBlockRange, maxRanges))
    .slice(0, maxRanges);
}

function readDownFrom(gap: BlockRange, read: ReadonlyArray<BlockRange>): number {
  const next = read.find(
    (range) => range.toBlock === gap.toBlock && range.fromBlock >= gap.fromBlock,
  );
  return next === undefined
    ? gap.toBlock
    : readDownFrom({ fromBlock: gap.fromBlock, toBlock: next.fromBlock - 1 }, read);
}

export function afterRead(
  state: ScanState | undefined,
  head: number,
  firstBlock: number,
  read: ReadonlyArray<BlockRange>,
): ScanState {
  const unread = gapsToRead(state, head, firstBlock).flatMap((gap) => {
    const left = { fromBlock: gap.fromBlock, toBlock: readDownFrom(gap, read) };
    return isEmpty(left) ? [] : [left];
  });
  return { readTo: Math.max(head, state?.readTo ?? head), unread };
}
