import { createFileRoute } from "@tanstack/react-router";
import { webAuth } from "@/server/ray";
import {
  webAuthChallengeResponse,
  webAuthPreflightResponse,
  webAuthTokenResponse,
} from "@/server/web-auth";

export const Route = createFileRoute("/auth")({
  server: {
    handlers: {
      GET: ({ request }) => webAuthChallengeResponse(webAuth(), request),
      POST: ({ request }) => webAuthTokenResponse(webAuth(), request),
      OPTIONS: () => webAuthPreflightResponse(),
    },
  },
});
