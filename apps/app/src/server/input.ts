import { Result } from "better-result";
import { ServerError } from "@/lib/wire";

export const WALLET_INDEX_MISSING =
  "Ray didn’t get a Unified Wallet number from 0 to 2. Choose a Unified Wallet and try again.";

export const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const walletIndexIn = (input: unknown): Result<number, ServerError> =>
  isObject(input) &&
  "index" in input &&
  typeof input.index === "number" &&
  Number.isInteger(input.index)
    ? Result.ok(input.index)
    : Result.err(new ServerError({ message: WALLET_INDEX_MISSING }));
