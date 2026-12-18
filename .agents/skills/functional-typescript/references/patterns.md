# Patterns

Each example compiles against `better-result` 3.x under `strict`. Check the installed types before copying one into a project on another major version.

## Immutable data (rule 1)

```ts
type LineItem = { readonly sku: string; readonly quantity: number; readonly cents: number };
type Cart = { readonly items: ReadonlyArray<LineItem> };

const addItem = (cart: Cart, item: LineItem): Cart => ({ ...cart, items: [...cart.items, item] });

const byPrice = (cart: Cart): ReadonlyArray<LineItem> => cart.items.toSorted((a, b) => a.cents - b.cents);

const totalCents = (cart: Cart): number =>
  cart.items.reduce((sum, item) => sum + item.cents * item.quantity, 0);
```

## Tagged errors and `Result` (rule 2)

These are the shapes the other examples build on. For naming, message content, defect versus recoverable, and boundary codecs, follow `adopt-better-result`'s `references/tagged-errors.md` and `references/result-boundaries.md`.

One class per distinct failure, with the facts a caller needs as fields:

```ts
import { Result, TaggedError } from "better-result";

class EmptyEmailError extends TaggedError("EmptyEmailError")<{ message: string }> {}

class EmailDomainError extends TaggedError("EmailDomainError")<{
  domain: string;
  message: string;
}> {}

type EmailError = EmptyEmailError | EmailDomainError;

const ALLOWED_DOMAIN = "company.com";

const validateEmail = (raw: string): Result<string, EmailError> => {
  const email = raw.trim().toLowerCase();
  if (email === "") {
    return Result.err(new EmptyEmailError({ message: "An email address is required" }));
  }
  const domain = email.split("@")[1] ?? "";
  if (domain !== ALLOWED_DOMAIN) {
    return Result.err(
      new EmailDomainError({ domain, message: `Emails must be @${ALLOWED_DOMAIN}, got @${domain}` }),
    );
  }
  return Result.ok(email);
};
```

Wrap a throwing API where it is called and keep the cause: `parseSettings` under rule 6 wraps `JSON.parse`, and `saveUser` under rule 3 wraps a database call.

A broken invariant is a defect, not a recoverable error:

```ts
import { panic } from "better-result";

const head = <T>(items: ReadonlyArray<T>): T => {
  const [first] = items;
  return first === undefined ? panic("head() needs a non-empty array; the caller checked length") : first;
};
```

## Functional core, imperative shell (rule 3)

The core takes its effects as `deps` and returns a `Result`. `Result.gen` keeps the steps flat, and `Result.await` lets it yield from a `Promise<Result>`:

```ts
import { Result, TaggedError } from "better-result";

type User = { readonly email: string; readonly createdAt: number };

class SaveUserError extends TaggedError("SaveUserError")<{
  email: string;
  message: string;
  cause: unknown;
}> {}

type RegisterDeps = {
  readonly now: () => number;
  readonly saveUser: (user: User) => Promise<Result<void, SaveUserError>>;
};

const registerUser = (deps: RegisterDeps) => (raw: string) =>
  Result.gen(async function* () {
    const email = yield* validateEmail(raw);
    const user: User = { email, createdAt: deps.now() };
    yield* Result.await(deps.saveUser(user));
    return Result.ok(user);
  });
```

The shell supplies the effects and turns every outcome into a response:

```ts
const saveUser = (user: User): Promise<Result<void, SaveUserError>> =>
  Result.tryPromise({
    try: () => database.insert("users", user),
    catch: (cause) =>
      new SaveUserError({ email: user.email, message: `Could not save ${user.email}`, cause }),
  });

const register = registerUser({ now: Date.now, saveUser });

const handle = async (body: string): Promise<Response> =>
  (await register(body)).match({
    ok: (user) => Response.json(user, { status: 201 }),
    err: (error) =>
      error.match({
        EmptyEmailError: (e) => Response.json({ error: e.message }, { status: 400 }),
        EmailDomainError: (e) => Response.json({ error: e.message }, { status: 422 }),
        SaveUserError: () => Response.json({ error: "Try again later" }, { status: 503 }),
      }),
  });
```

## Discriminated unions (rule 4)

```ts
type RequestState<T> =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "success"; readonly data: T }
  | { readonly status: "failure"; readonly message: string };

const renderStatus = (state: RequestState<string>): string => {
  switch (state.status) {
    case "idle":
      return "Ready";
    case "loading":
      return "Loading…";
    case "success":
      return state.data;
    case "failure":
      return `Error: ${state.message}`;
    default: {
      const unreachable: never = state;
      return unreachable;
    }
  }
};
```

## Flat composition (rule 5)

Chain short pipelines with methods; reach for `Result.gen` when there are three or more fallible steps. For async pipelines, `adopt-better-result`'s `references/vertical-slice-migration.md` gives the order of preference:

```ts
const emailDomain = (raw: string): Result<string, EmailError> =>
  validateEmail(raw).map((email) => email.slice(email.indexOf("@") + 1));
```

## Type guards instead of casts (rule 6)

Narrow parsed data with a guard inside the `try`, so no `unknown` or `any` leaves the boundary:

```ts
import { Result, TaggedError } from "better-result";

type Settings = { readonly retries: number };

class ParseJsonError extends TaggedError("ParseJsonError")<{ message: string; cause: unknown }> {}
class SettingsShapeError extends TaggedError("SettingsShapeError")<{ message: string }> {}

const isSettings = (value: unknown): value is Settings =>
  typeof value === "object" &&
  value !== null &&
  "retries" in value &&
  typeof value.retries === "number";

const readSettings = (raw: string): Settings | undefined => {
  const value: unknown = JSON.parse(raw);
  return isSettings(value) ? value : undefined;
};

const parseSettings = (raw: string): Result<Settings, ParseJsonError | SettingsShapeError> =>
  Result.try({
    try: () => readSettings(raw),
    catch: (cause) => new ParseJsonError({ message: "The settings are not valid JSON", cause }),
  }).andThen((settings) =>
    settings === undefined
      ? Result.err(new SettingsShapeError({ message: "Settings need a numeric retries field" }))
      : Result.ok(settings),
  );
```

## Testing `Result`s

Assert on the branch first, then on the value or the error's `_tag` and fields:

```ts
import { describe, expect, it } from "vitest";

describe("validateEmail", () => {
  it("lowercases a valid address", () => {
    const result = validateEmail(" Ada@Company.com ");
    expect(result.isOk() && result.value).toBe("ada@company.com");
  });

  it("names the domain it rejects", () => {
    const result = validateEmail("ada@example.com");
    expect(result.isErr() && result.error).toMatchObject({
      _tag: "EmailDomainError",
      domain: "example.com",
    });
  });
});
```

Import the test functions from the project's runner (`vite-plus/test` in a Vite+ project).
