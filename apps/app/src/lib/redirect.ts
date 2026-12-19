import { redirect } from "@tanstack/react-router";
import { panic } from "better-result";

export function sendToSignIn(from?: string): never {
  redirect({ to: "/sign-in", search: from === undefined ? {} : { redirect: from }, throw: true });
  return panic("redirect() with throw: true always throws");
}
