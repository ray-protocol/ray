import "react";

declare module "react" {
  interface CSSProperties {
    readonly "--h"?: number;
    readonly "--ht"?: number;
  }
}
