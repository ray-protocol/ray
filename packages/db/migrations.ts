export const migrationsDir = decodeURIComponent(new URL("./migrations", import.meta.url).pathname);

export const LOCAL_DATABASE_ID = "ray-local";

export const localStateDir = decodeURIComponent(
  new URL("../../.cloudflare/state", import.meta.url).pathname,
);
