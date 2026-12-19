import { useEffect, useState } from "react";

export const nowMs = (): number => performance.timeOrigin + performance.now();

export function useNowMs(active: boolean, everyMs = 1000): number {
  const [now, setNow] = useState(nowMs);
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const timer = setInterval(() => setNow(nowMs()), everyMs);
    return () => clearInterval(timer);
  }, [active, everyMs]);
  return now;
}
