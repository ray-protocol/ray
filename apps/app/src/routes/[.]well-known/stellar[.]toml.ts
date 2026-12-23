import { createFileRoute } from "@tanstack/react-router";
import { webAuth } from "@/server/ray";
import { stellarTomlResponse } from "@/server/web-auth";

export const Route = createFileRoute("/.well-known/stellar.toml")({
  server: {
    handlers: {
      GET: () => stellarTomlResponse(webAuth()),
    },
  },
});
