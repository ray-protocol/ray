import { SESSION_SECONDS } from "@rayprotocol/core/sign-in";
import { createServerOnlyFn } from "@tanstack/react-start";
import {
  deleteCookie,
  getCookie,
  getRequestProtocol,
  setCookie,
} from "@tanstack/react-start/server";
import { sendToSignIn } from "@/lib/redirect";
import { ray } from "./ray.ts";

const SESSION_COOKIE = "ray_session";

export const currentOwner = createServerOnlyFn((): Promise<string | undefined> =>
  ray().signIn.ownerOfSession(getCookie(SESSION_COOKIE)),
);

export const requireOwner = createServerOnlyFn(async (): Promise<string> => {
  const owner = await currentOwner();
  return owner ?? sendToSignIn();
});

export const startSession = createServerOnlyFn((token: string) => {
  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: getRequestProtocol() === "https",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
});

export const endSession = createServerOnlyFn(() => {
  deleteCookie(SESSION_COOKIE, { path: "/" });
});
