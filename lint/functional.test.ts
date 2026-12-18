import { describe, it } from "vite-plus/test";
import { RuleTester } from "vite-plus/lint/plugins-dev";
import { noClass, noThrow, noTry } from "./functional.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "ts" } } });

tester.run("no-class", noClass, {
  valid: [
    'class EmptyEmailError extends TaggedError("EmptyEmailError")<{ message: string }> {}',
    'const E = class extends TaggedError("E") {};',
  ],
  invalid: [
    { code: "class UserService {}", errors: [{ messageId: "noClass" }] },
    { code: "class WalletIdError extends Error {}", errors: [{ messageId: "noClass" }] },
    { code: 'class X extends Other("X") {}', errors: [{ messageId: "noClass" }] },
    { code: "const Y = class {};", errors: [{ messageId: "noClass" }] },
  ],
});

tester.run("no-throw", noThrow, {
  valid: ['const fail = () => panic("unreachable");'],
  invalid: [{ code: 'throw new Error("x");', errors: [{ messageId: "noThrow" }] }],
});

tester.run("no-try", noTry, {
  valid: ["const parsed = Result.try(() => JSON.parse(raw));"],
  invalid: [{ code: "try { f(); } catch { g(); }", errors: [{ messageId: "noTry" }] }],
});
