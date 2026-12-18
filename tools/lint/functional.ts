import { definePlugin, defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const extendsTaggedError = (node: ESTree.Class): boolean => {
  const base =
    node.superClass?.type === "TSInstantiationExpression"
      ? node.superClass.expression
      : node.superClass;
  return (
    base?.type === "CallExpression" &&
    base.callee.type === "Identifier" &&
    base.callee.name === "TaggedError"
  );
};

export const noClass = defineRule({
  meta: {
    messages: {
      noClass:
        'Export plain functions and records. A class only declares a TaggedError: class X extends TaggedError("X")<{ message: string }> {}.',
    },
  },
  create(context) {
    const check = (node: ESTree.Class) => {
      if (!extendsTaggedError(node)) {
        context.report({ node, messageId: "noClass" });
      }
    };
    return { ClassDeclaration: check, ClassExpression: check };
  },
});

export const noThrow = defineRule({
  meta: {
    messages: {
      noThrow:
        "Return Result.err(new SomeTaggedError(...)) for a recoverable failure, or call panic(message, cause) for a broken invariant.",
    },
  },
  create(context) {
    return {
      ThrowStatement(node) {
        context.report({ node, messageId: "noThrow" });
      },
    };
  },
});

export const noTry = defineRule({
  meta: {
    messages: {
      noTry: "Wrap the throwing call in Result.try or Result.tryPromise from better-result.",
    },
  },
  create(context) {
    return {
      TryStatement(node) {
        context.report({ node, messageId: "noTry" });
      },
    };
  },
});

export default definePlugin({
  meta: { name: "functional" },
  rules: { "no-class": noClass, "no-throw": noThrow, "no-try": noTry },
});
