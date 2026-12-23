import { TaggedError } from "better-result";
import type { Result } from "better-result";
import type { Address, Hex } from "viem";
import type { EvmChainName, EvmTestnet } from "../chains.ts";
import type { AttestedMessage, MalformedCctpMessageError } from "../cctp/message.ts";

export type LegOutcome =
  | { readonly status: "burned"; readonly amount: bigint; readonly maxFee: bigint }
  | { readonly status: "failed"; readonly amount: bigint; readonly balance: bigint };

export type Redelivery =
  | { readonly status: "open" }
  | { readonly status: "refused"; readonly reason: string };

export class EvmRpcError extends TaggedError("EvmRpcError")<{
  chain: EvmChainName;
  operation: string;
  message: string;
  cause: unknown;
}> {}

export class DeliveryRevertedError extends TaggedError("DeliveryRevertedError")<{
  hash: Hex;
  message: string;
}> {}

export class LegEventMissingError extends TaggedError("LegEventMissingError")<{
  hash: Hex;
  receivingAddress: Address;
  events: number;
  message: string;
}> {}

export type EvmChainClient = {
  readonly chain: EvmTestnet;
  readonly relayer: Address;
  readonly hasRayFactory: () => Promise<Result<boolean, EvmRpcError>>;
  readonly usdcBalance: (holder: Address) => Promise<Result<bigint, EvmRpcError>>;
  readonly isDelivered: (attested: AttestedMessage) => Promise<Result<boolean, EvmRpcError>>;
  readonly deliver: (attested: AttestedMessage) => Promise<Result<Hex, EvmRpcError>>;
  readonly redelivery: (attested: AttestedMessage) => Promise<Result<Redelivery, EvmRpcError>>;
  readonly legOutcome: (
    hash: Hex,
    receivingAddress: Address,
  ) => Promise<Result<LegOutcome, EvmRpcError | DeliveryRevertedError | LegEventMissingError>>;
};

export type StellarLeg = {
  readonly domain: number;
  readonly amount: bigint;
  readonly maxFee: bigint;
};

export type WithdrawCall = {
  readonly owner: string;
  readonly index: number;
  readonly recipient: string;
  readonly stellarAmount: bigint;
  readonly legs: ReadonlyArray<StellarLeg>;
};

export type InspectedWithdrawal = WithdrawCall & {
  readonly expiresAt: number;
  readonly hash: string;
};

export type Landed = { readonly hash: string; readonly ledger: number };

export type ContractEvent = {
  readonly contract: string;
  readonly topics: ReadonlyArray<unknown>;
  readonly data: unknown;
};

export type SentTransaction = Landed & { readonly events: ReadonlyArray<ContractEvent> };

export type FeeBumped = { readonly xdr: string; readonly hash: string };

export class StellarRpcError extends TaggedError("StellarRpcError")<{
  operation: string;
  message: string;
  cause: unknown;
}> {}

export class StellarTransactionError extends TaggedError("StellarTransactionError")<{
  hash: string;
  status: string;
  message: string;
}> {}

export class WithdrawalArgumentError extends TaggedError("WithdrawalArgumentError")<{
  owner: string;
  index: number;
  message: string;
  cause: unknown;
}> {}

export class TransactionXdrError extends TaggedError("TransactionXdrError")<{
  message: string;
  cause: unknown;
}> {}

export class AlreadyFeeBumpedError extends TaggedError("AlreadyFeeBumpedError")<{
  hash: string;
  message: string;
}> {}

export class FeeBumpError extends TaggedError("FeeBumpError")<{
  feeSource: string;
  message: string;
  cause: unknown;
}> {}

export class NotAWithdrawalError extends TaggedError("NotAWithdrawalError")<{
  reason: string;
  message: string;
}> {
  constructor(args: Readonly<{ reason: string }>) {
    super({
      ...args,
      message: `Ray only sends an Owner's signed RayController.withdraw call, and ${args.reason}.`,
    });
  }
}

export class WithdrawalSimulationError extends TaggedError("WithdrawalSimulationError")<{
  owner: string;
  message: string;
}> {}

export class NonceAlreadyUsedError extends TaggedError("NonceAlreadyUsedError")<{
  nonce: string;
  message: string;
  cause: unknown;
}> {
  constructor(args: Readonly<{ nonce: string; cause: unknown }>) {
    super({
      ...args,
      message: `Stellar's MessageTransmitter already received the message with nonce ${args.nonce}, so its USDC was minted before`,
    });
  }
}

export type StellarError = StellarRpcError | StellarTransactionError;

export type StellarClient = {
  readonly feeSource: string;
  readonly buildWithdrawal: (
    call: WithdrawCall,
    expiresAt: number,
  ) => Promise<Result<string, StellarRpcError | WithdrawalArgumentError>>;
  readonly inspectWithdrawal: (
    signedXdr: string,
  ) => Result<InspectedWithdrawal, TransactionXdrError | NotAWithdrawalError>;
  readonly simulateWithdrawal: (
    signedXdr: string,
  ) => Promise<Result<void, StellarRpcError | WithdrawalSimulationError | TransactionXdrError>>;
  readonly feeBump: (
    signedXdr: string,
  ) => Result<FeeBumped, TransactionXdrError | AlreadyFeeBumpedError | FeeBumpError>;
  readonly findTransaction: (
    hash: string,
  ) => Promise<Result<SentTransaction | undefined, StellarError>>;
  readonly submit: (transactionXdr: string) => Promise<Result<SentTransaction, StellarError>>;
  readonly mintAndForward: (
    burn: AttestedMessage,
  ) => Promise<Result<Landed, StellarError | NonceAlreadyUsedError>>;
  readonly findMint: (
    burn: AttestedMessage,
    fromLedger: number,
  ) => Promise<Result<Landed | undefined, StellarRpcError>>;
  readonly xlmBalance: (account: string) => Promise<Result<bigint, StellarRpcError>>;
  readonly usdcBalance: (address: string) => Promise<Result<bigint | undefined, StellarRpcError>>;
};

export type TransactionSigner = (
  transactionXdr: string,
) => Result<string, TransactionXdrError> | Promise<Result<string, TransactionXdrError>>;

export type AttestationRequest = {
  readonly sourceDomain: number;
  readonly txHash: string;
  readonly count?: number;
  readonly timeoutMs?: number;
  readonly everyMs?: number;
};

export class IrisRequestError extends TaggedError("IrisRequestError")<{
  url: string;
  message: string;
  cause: unknown;
}> {}

export class IrisTimeoutError extends TaggedError("IrisTimeoutError")<{
  sourceDomain: number;
  txHash: string;
  timeoutMs: number;
  lastAnswer: string;
  message: string;
}> {}

export class IrisFeeRequestError extends TaggedError("IrisFeeRequestError")<{
  sourceDomain: number;
  destinationDomain: number;
  message: string;
  cause: unknown;
}> {}

export class NoFastTransferTierError extends TaggedError("NoFastTransferTierError")<{
  sourceDomain: number;
  destinationDomain: number;
  answer: string;
  message: string;
}> {}

export type CctpAttestations = {
  readonly fastTransferFeeBps: (
    sourceDomain: number,
    destinationDomain: number,
  ) => Promise<Result<number, IrisFeeRequestError | NoFastTransferTierError>>;
  readonly waitForAttestation: (
    request: AttestationRequest,
  ) => Promise<
    Result<ReadonlyArray<AttestedMessage>, IrisTimeoutError | MalformedCctpMessageError>
  >;
};
