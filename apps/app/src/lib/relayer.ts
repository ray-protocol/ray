import { createRelayerClient } from "@rayprotocol/relayer-client/client";
import { RELAYER_URL } from "./relayer-url.ts";

export const relayer = createRelayerClient({ baseUrl: RELAYER_URL });
