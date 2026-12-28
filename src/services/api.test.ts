import { afterEach, expect, it, vi } from "vitest";
import { createClients } from "./api";
const urls = {
  catalogue: "https://catalogue.example/api",
  loan: "https://loan.example/api",
  notification: "https://notification.example/api",
};
afterEach(() => {
  vi.unstubAllGlobals();
});
it("sends no credentials for public browsing and creates a correlation ID", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json([]));
  vi.stubGlobal("fetch", fetch);
  await createClients(urls).catalogue.list();
  const [url, opts] = fetch.mock.calls[0];
  expect(url).toBe(urls.catalogue + "/devices");
  expect(opts.headers.has("authorization")).toBe(false);
  expect(opts.headers.get("x-correlation-id")).toBeTruthy();
});
it("forwards a bearer token and request ID only to the configured services", async () => {
  const fetch = vi.fn().mockImplementation(() => Response.json({}));
  vi.stubGlobal("fetch", fetch);
  const api = createClients(urls, async () => "sample");
  await api.loan.list({ correlationId: "abc" });
  await api.catalogue.list({ correlationId: "abc" });
  await api.loan.reserve("ipad-air", "retry", { correlationId: "abc" });
  await api.notification.joinWaitlist("ipad-air", { correlationId: "abc" });
  expect(fetch.mock.calls.map((c) => c[0])).toEqual([
    urls.loan + "/loans",
    urls.catalogue + "/devices",
    urls.loan + "/loans",
    urls.notification + "/waitlist",
  ]);
  for (const [, opts] of fetch.mock.calls) {
    expect(opts.headers.get("authorization")).toBe("Bearer sample");
    expect(opts.headers.get("x-correlation-id")).toBe("abc");
    expect(opts.redirect).toBe("error");
  }
  expect(fetch.mock.calls[2][1].headers.get("idempotency-key")).toBe("retry");
});
it("blocks anonymous loan requests before sending", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(createClients(urls).loan.list()).rejects.toMatchObject({
    status: 401,
  });
  await expect(
    createClients(urls).loan.reserve("ipad-air", "abc"),
  ).rejects.toMatchObject({ status: 401 });
  expect(fetch).not.toHaveBeenCalled();
});
it.each([401, 403, 404, 409])("preserves HTTP %i", async (status) => {
  vi.stubGlobal("fetch", async () => new Response(null, { status }));
  await expect(createClients(urls).catalogue.list()).rejects.toMatchObject({
    status,
  });
});

it("sends a protected PATCH without accepting device or student details", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal("fetch", fetch);
  await expect(
    createClients(urls).loan.handover("a", "collect"),
  ).rejects.toMatchObject({ status: 401 });
  expect(fetch).not.toHaveBeenCalled();
  await createClients(urls, async () => "sample").loan.handover(
    "a/b",
    "return",
    { correlationId: "demo" },
  );
  const [url, opts] = fetch.mock.calls[0];
  expect(url).toBe(urls.loan + "/loans/a%2Fb/return");
  expect(opts.method).toBe("PATCH");
  expect(opts.headers.get("authorization")).toBe("Bearer sample");
  expect(opts.headers.get("x-correlation-id")).toBe("demo");
  expect(opts.body).toBeUndefined();
});
