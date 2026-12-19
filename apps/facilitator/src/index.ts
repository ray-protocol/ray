import { composeRay, evmSettlement } from "./ray.ts";
import { createApp } from "./routes.ts";

export default createApp(composeRay(evmSettlement));
