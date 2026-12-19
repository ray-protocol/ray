import { exports } from "cloudflare:workers";
import { composeRelayer, livePorts } from "./ray.ts";
import { withdrawalRelay } from "./relay.ts";
import { createApp } from "./routes.ts";

const relayerFor = composeRelayer(livePorts);

export class WithdrawalRelay extends withdrawalRelay(relayerFor) {}

export default createApp(relayerFor, () => (id) => exports.WithdrawalRelay.getByName(id).start(id));
