import handler from "@tanstack/react-start/server-entry";
import { liveRelayer } from "./server/relayer.ts";
import { withdrawalRelay } from "./server/withdrawal-relay.ts";

export class WithdrawalRelay extends withdrawalRelay(liveRelayer) {}

export default handler;
