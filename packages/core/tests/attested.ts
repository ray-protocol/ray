import { panic } from "better-result";
import { isHex } from "viem";
import { parseCctpMessage } from "../cctp.ts";
import type { AttestedMessage } from "../cctp.ts";
import fixtures from "./fixtures/iris.json" with { type: "json" };

export function attestedIn(recording: keyof typeof fixtures): ReadonlyArray<AttestedMessage> {
  const body = fixtures[recording].answers.at(-1)?.body;
  const messages = (body !== undefined && "messages" in body ? body.messages : undefined) ?? [];
  return messages.map(({ message, attestation }) =>
    isHex(message) && isHex(attestation)
      ? { message, attestation, header: parseCctpMessage(message).unwrap() }
      : panic("The recorded Iris answer holds a message that isn't hex"),
  );
}
