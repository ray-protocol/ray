import type { RelayerClientError } from "@rayprotocol/relayer-client/client";
import type { Result } from "better-result";
import { useEffect, useEffectEvent, useState } from "react";

export type Polled<T> = {
  readonly value: T | undefined;
  readonly error: string | undefined;
  readonly loaded: boolean;
};

export function usePolled<T>(
  read: () => Promise<Result<T, RelayerClientError>>,
  delayMs: (latest: T | undefined) => number | undefined,
  key: string,
): Polled<T> {
  const [state, setState] = useState<Polled<T>>({
    value: undefined,
    error: undefined,
    loaded: false,
  });
  const readNow = useEffectEvent(read);
  const delayFor = useEffectEvent(delayMs);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest: T | undefined;
    const tick = async () => {
      const result = await readNow();
      if (stopped) {
        return;
      }
      if (result.isOk()) {
        latest = result.value;
        setState({ value: result.value, error: undefined, loaded: true });
      } else {
        setState((previous) => ({
          value: previous.value,
          error: result.error.message,
          loaded: true,
        }));
      }
      const wait = delayFor(latest);
      if (wait !== undefined) {
        timer = setTimeout(() => void tick(), wait);
      }
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [key]);

  return state;
}
