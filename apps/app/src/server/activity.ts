import type { ChainBalance, WalletActivity } from "@rayprotocol/core/activity";
import type { DatabaseError } from "@rayprotocol/core/owners";
import { createServerFn } from "@tanstack/react-start";
import { Result } from "better-result";
import { ServerError, toWire } from "@/lib/wire";
import type { Wire } from "@/lib/wire";
import { ray } from "./ray.ts";
import { requireOwner } from "./session.ts";

export type WalletBalances = {
  readonly index: number;
  readonly chains: ReadonlyArray<ChainBalance>;
};

export type OwnerBalances = { readonly wallets: ReadonlyArray<WalletBalances> };

export type WalletWithActivity = {
  readonly index: number;
  readonly activity: WalletActivity;
};

export type OwnerActivity = { readonly wallets: ReadonlyArray<WalletWithActivity> };

const walletIndex = (input: unknown): number | undefined =>
  typeof input === "object" && input !== null && "index" in input && Number.isInteger(input.index)
    ? Number(input.index)
    : undefined;

export const getBalances = createServerFn({ method: "GET" }).handler(
  async (): Promise<Wire<OwnerBalances>> => {
    const owner = await requireOwner();
    const { owners, activity } = ray();
    const wallets = await owners.unifiedWallets(owner);
    return toWire(
      await wallets.andThenAsync(async ({ items }) =>
        Result.ok({
          wallets: await Promise.all(
            items.map(async (wallet) => ({
              index: wallet.index,
              chains: await activity.balances(wallet.receivingAddress),
            })),
          ),
        }),
      ),
    );
  },
);

export const getWalletActivity = createServerFn({ method: "GET" })
  .validator((input: unknown) => ({ index: walletIndex(input) }))
  .handler(async ({ data }): Promise<Wire<WalletActivity>> => {
    const owner = await requireOwner();
    const { owners, activity } = ray();
    const wallets = await owners.unifiedWallets(owner);
    return toWire(
      await wallets.andThenAsync(
        ({ items }): Promise<Result<WalletActivity, ServerError | DatabaseError>> => {
          const wallet = items.find((item) => item.index === data.index);
          return wallet === undefined
            ? Promise.resolve(
                Result.err(
                  new ServerError({
                    message:
                      data.index === undefined
                        ? "A Unified Wallet number is a whole number from 0 to 2."
                        : `You have no Unified Wallet with the number ${data.index}.`,
                  }),
                ),
              )
            : activity.activity(wallet.receivingAddress);
        },
      ),
    );
  });

export const getOwnerActivity = createServerFn({ method: "GET" }).handler(
  async (): Promise<Wire<OwnerActivity>> => {
    const owner = await requireOwner();
    const { owners, activity } = ray();
    const wallets = await owners.unifiedWallets(owner);
    return toWire(
      await wallets.andThenAsync(async ({ items }) =>
        Result.all(
          await Promise.all(
            items.map(async (wallet) =>
              (await activity.activity(wallet.receivingAddress)).map(
                (read): WalletWithActivity => ({ index: wallet.index, activity: read }),
              ),
            ),
          ),
        ).map((read): OwnerActivity => ({ wallets: read })),
      ),
    );
  },
);
