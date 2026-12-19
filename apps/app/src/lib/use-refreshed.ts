import { use, useEffect, useEffectEvent, useState } from "react";

type Refreshed<T> = { readonly source: Promise<T>; readonly value: T; readonly round: number };

export function useRefreshed<T>(
  first: Promise<T>,
  refresh: () => Promise<T | undefined>,
  delayMs: (latest: T) => number,
): T {
  const loaded = use(first);
  const [held, setState] = useState<Refreshed<T>>({ source: first, value: loaded, round: 0 });
  const state =
    held.source === first ? held : { source: first, value: loaded, round: held.round + 1 };
  if (state !== held) {
    setState(state);
  }
  const wait = delayMs(state.value);
  const fetchNext = useEffectEvent(refresh);

  useEffect(() => {
    let stopped = false;
    const run = () => {
      void fetchNext().then((next) => {
        if (!stopped) {
          setState((current) => ({
            ...current,
            value: next ?? current.value,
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

  return state.value;
}
