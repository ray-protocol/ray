export { WithdrawalRelay } from "../src/server/withdrawal-relay.ts";

export default {
  fetch: (): Response => new Response(null, { status: 404 }),
};
