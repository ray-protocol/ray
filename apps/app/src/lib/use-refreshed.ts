import { use, useEffect, useEffectEvent, useState } from "react";

export type Refreshed<T> = { readonly value: T; readonly failed: boolean };

type Held<T> = Refreshed<T> & { readonly source: Promise<T>; readonly round: number };

export function useRefreshed<T>(
  first: Promise<T>,
  refresh: () => Promise<T | undefined>,
  delayMs: (latest: T) => number,
): Refreshed<T> {
  const loaded = use(first);
  const [held, setHeld] = useState<Held<T>>({
    source: first,
    value: loaded,
    failed: false,
    round: 0,
  });
  const state =
    held.source === first
      ? held
      : { source: first, value: loaded, failed: false, round: held.round + 1 };
  if (state !== held) {
    setHeld(state);
  }
  const wait = delayMs(state.value);
  const fetchNext = useEffectEvent(refresh);

  useEffect(() => {
    let stopped = false;
    const run = () => {
      void fetchNext().then((next) => {
        if (!stopped) {
          setHeld((current) => ({
            ...current,
            value: next ?? current.value,
            failed: next === undefined,
            round: current.round + 1,
          }));
        }
      });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", onVisible);
        run();
      }
    };
    const timer = setTimeout(() => {
      if (document.visibilityState === "visible") {
        run();
        return;
      }
      document.addEventListener("visibilitychange", onVisible);
    }, wait);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [state.round, wait]);

  return { value: state.value, failed: state.failed };
}
