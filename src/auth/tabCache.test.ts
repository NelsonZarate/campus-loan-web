// @vitest-environment jsdom
import { Auth0Client } from "@auth0/auth0-spa-js";
import { afterEach, expect, it, vi } from "vitest";
import { createTabCache } from "./tabCache";

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it("restores a valid Auth0 session on reload and clears it on logout", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const scope = "openid profile email";
  const audience = "https://api.example.org";
  const client = () =>
    new Auth0Client({
      domain: "tenant.example.org",
      clientId: "test",
      authorizationParams: { audience, scope },
      cache: createTabCache(),
    });
  const cache = createTabCache();
  const base = "@@auth0spajs@@::test::";
  sessionStorage.setItem("pending-loan", "keep");
  await cache.set(base + "@@user@@", {
    id_token: "sample",
    decodedToken: { user: { sub: "student" }, claims: {} },
  });
  await cache.set(base + audience + "::" + scope, {
    body: { access_token: "sample-access", scope, audience, client_id: "test" },
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
  });
  const refreshed = client();
  await refreshed.checkSession();
  expect((await refreshed.getUser())?.sub).toBe("student");
  expect(await refreshed.getTokenSilently({ cacheMode: "cache-only" })).toBe(
    "sample-access",
  );
  expect(fetcher).not.toHaveBeenCalled();
  await refreshed.logout({ openUrl: false });
  expect(await client().getUser()).toBeUndefined();
  expect(await createTabCache().allKeys?.()).toEqual([]);
  expect(sessionStorage.getItem("pending-loan")).toBe("keep");
});

it("falls back to memory when storage is disabled", async () => {
  vi.stubGlobal("sessionStorage", undefined);
  const cache = createTabCache();
  await cache.set("key", "value");
  expect(await cache.get("key")).toBe("value");
});
