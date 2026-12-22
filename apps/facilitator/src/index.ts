import { composeRay, raySettlements } from "./ray.ts";
import { createApp } from "./routes.ts";

export default createApp(composeRay(raySettlements));
