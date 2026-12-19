import type { Challenge } from "@rayprotocol/core/sign-in";
import { createServerFn } from "@tanstack/react-start";
import { Result } from "better-result";
import { toWire } from "@/lib/wire";
import type { Wire } from "@/lib/wire";
import { ray } from "./ray.ts";
import { currentOwner, endSession, startSession } from "./session.ts";

const stringField = (input: unknown, field: string): string =>
  typeof input === "object" && input !== null && field in input
    ? String(Object.getOwnPropertyDescriptor(input, field)?.value ?? "")
    : "";

export const getSignedInOwner = createServerFn({ method: "GET" }).handler(
  async (): Promise<string | null> => (await currentOwner()) ?? null,
);

export const getChallenge = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ account: stringField(input, "account") }))
  .handler(({ data }): Wire<Challenge> => toWire(ray().signIn.challenge(data.account)));

export const signIn = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ transaction: stringField(input, "transaction") }))
  .handler(async ({ data }): Promise<Wire<string>> => {
    const session = await ray().signIn.signIn(data.transaction);
    return toWire(
      session.map(({ owner, token }) => {
        startSession(token);
        return owner;
      }),
    );
  });

export const signOut = createServerFn({ method: "POST" }).handler((): Wire<null> => {
  endSession();
  return toWire(Result.ok(null));
});
