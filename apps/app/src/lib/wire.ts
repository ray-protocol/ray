import { Result, TaggedError } from "better-result";

export type Wire<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly message: string };

export class ServerError extends TaggedError("ServerError")<{ message: string }> {}

export function toWire<T, E extends { readonly message: string }>(result: Result<T, E>): Wire<T> {
  return result.match({
    ok: (value): Wire<T> => ({ ok: true, value }),
    err: (error): Wire<T> => ({ ok: false, message: error.message }),
  });
}

export function fromWire<T>(wire: Wire<T>): Result<T, ServerError> {
  return wire.ok ? Result.ok(wire.value) : Result.err(new ServerError({ message: wire.message }));
}

export async function callServer<T>(call: () => Promise<Wire<T>>): Promise<Result<T, ServerError>> {
  const answer = await Result.tryPromise({
    try: call,
    catch: () =>
      new ServerError({ message: "Ray didn’t answer. Check your connection and try again." }),
  });
  return answer.andThen(fromWire);
}

export async function refreshed<T>(call: () => Promise<Wire<T>>): Promise<Wire<T> | undefined> {
  return (await Result.tryPromise(call)).match({
    ok: (wire) => (wire.ok ? wire : undefined),
    err: () => undefined,
  });
}
