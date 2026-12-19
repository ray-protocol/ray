import { createApp } from "./app.ts";
import { rayFacilitator } from "./evm.ts";

export { Owner } from "./owner.ts";

export default createApp({ facilitatorFor: rayFacilitator, now: () => Date.now() });
