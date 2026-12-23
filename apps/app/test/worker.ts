import { liveRelayer } from "../src/server/relayer.ts";
import { withdrawalRelay } from "../src/server/withdrawal-relay.ts";

export class WithdrawalRelay extends withdrawalRelay(liveRelayer) {}

export default {
  fetch: (): Response => new Response(null, { status: 404 }),
};
