import { Result, TaggedError } from "better-result";
import { isHex } from "viem";
import type { Hex } from "viem";

export class PrivateKeyError extends TaggedError("PrivateKeyError")<{
  name: string;
  message: string;
}> {
  constructor(args: Readonly<{ name: string }>) {
    super({ ...args, message: `${args.name} must be a 32-byte hex private key with 0x` });
  }
}

export function privateKey(name: string, value: string): Result<Hex, PrivateKeyError> {
  return isHex(value, { strict: true }) && value.length === 66
    ? Result.ok(value)
    : Result.err(new PrivateKeyError({ name }));
}
