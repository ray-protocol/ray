import { RAY_FACTORY } from "@rayprotocol/core/ray-factory";
import { StrKey } from "@stellar/stellar-sdk";
import { Result, TaggedError } from "better-result";
import { bytesToHex, pad } from "viem";
import type { Hex } from "viem";
import type { AttestedMessage } from "../cctp/iris.ts";
import { STELLAR_TESTNET } from "../testnet.ts";

export class UnexpectedMessageError extends TaggedError("UnexpectedMessageError")<{
  nonce: Hex;
  expected: string;
  message: string;
}> {}

export class LegMessagesError extends TaggedError("LegMessagesError")<{
  domain: number;
  messages: number;
  message: string;
}> {}

const contractBytes32 = (contract: string): Hex => bytesToHex(StrKey.decodeContract(contract));

const RAY_ROUTER_SENDER = contractBytes32(STELLAR_TESTNET.rayRouter);
const RAY_FACTORY_RECIPIENT = pad(RAY_FACTORY, { size: 32 }).toLowerCase();
const STELLAR_TOKEN_MESSENGER_MINTER = contractBytes32(STELLAR_TESTNET.tokenMessengerMinter);
const STELLAR_CCTP_FORWARDER = contractBytes32(STELLAR_TESTNET.cctpForwarder);

export function checkLegMessage(
  attested: AttestedMessage,
  destinationDomain: number,
): Result<AttestedMessage, UnexpectedMessageError> {
  const { header } = attested;
  return header.sourceDomain === STELLAR_TESTNET.domain &&
    header.destinationDomain === destinationDomain &&
    header.sender.toLowerCase() === RAY_ROUTER_SENDER &&
    header.recipient.toLowerCase() === RAY_FACTORY_RECIPIENT
    ? Result.ok(attested)
    : Result.err(
        unexpected(
          header.nonce,
          `a Leg from RayRouter to RayFactory on domain ${destinationDomain}`,
        ),
      );
}

export function matchLegMessages(
  legs: ReadonlyArray<{ readonly domain: number }>,
  messages: ReadonlyArray<AttestedMessage>,
): Result<ReadonlyArray<AttestedMessage>, LegMessagesError | UnexpectedMessageError> {
  return Result.all(
    legs.map(({ domain }) => {
      const sent = messages.filter(({ header }) => header.destinationDomain === domain);
      const [message] = sent;
      return message === undefined || sent.length !== 1
        ? Result.err(
            new LegMessagesError({
              domain,
              messages: sent.length,
              message: `Circle Iris lists ${sent.length} messages from the Withdrawal to domain ${domain}, not one, so the relay script stopped before delivering any Leg`,
            }),
          )
        : checkLegMessage(message, domain);
    }),
  );
}

export function checkBurnToStellar(
  attested: AttestedMessage,
): Result<AttestedMessage, UnexpectedMessageError> {
  const { header } = attested;
  return header.destinationDomain === STELLAR_TESTNET.domain &&
    header.recipient.toLowerCase() === STELLAR_TOKEN_MESSENGER_MINTER &&
    header.destinationCaller.toLowerCase() === STELLAR_CCTP_FORWARDER
    ? Result.ok(attested)
    : Result.err(
        unexpected(header.nonce, "a burn to Stellar that only the CctpForwarder can mint"),
      );
}

function unexpected(nonce: Hex, expected: string): UnexpectedMessageError {
  return new UnexpectedMessageError({
    nonce,
    expected,
    message: `Circle message ${nonce} isn't ${expected}, so the relay script stopped before paying to deliver it`,
  });
}
