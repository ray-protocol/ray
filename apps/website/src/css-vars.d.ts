import "react";

declare module "react" {
  interface CSSProperties {
    readonly "--h"?: number;
    readonly "--hm"?: number;
    readonly "--ht"?: number;
  }
}
