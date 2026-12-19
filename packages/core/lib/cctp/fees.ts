const TEN_THOUSANDTHS_PER_BPS = 10_000;
const PARTS_PER_TEN_THOUSANDTH_OF_A_BPS = 100_000_000n;
const MAX_FEE_PERCENT_OF_QUOTE = 120n;

export function maxFeeFor(amount: bigint, minimumFeeBps: number): bigint {
  const rate = BigInt(Math.round(minimumFeeBps * TEN_THOUSANDTHS_PER_BPS));
  const fee = ceilDiv(amount * rate, PARTS_PER_TEN_THOUSANDTH_OF_A_BPS);
  return ceilDiv(fee * MAX_FEE_PERCENT_OF_QUOTE, 100n);
}

function ceilDiv(a: bigint, b: bigint): bigint {
  return (a + b - 1n) / b;
}
