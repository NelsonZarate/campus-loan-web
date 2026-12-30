// @vitest-environment jsdom
import { vi, it, expect, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "./App";
const auth = vi.hoisted(() => ({
  user: undefined as
    undefined | { sub: string; email_verified?: boolean; roles?: string[] },
  isAuthenticated: false,
  getAccessTokenSilently: vi.fn(),
  loginWithRedirect: vi.fn(),
  logout: vi.fn(),
}));
vi.mock("@auth0/auth0-react", () => ({ useAuth0: () => auth }));
const config = {
  claim: "roles",
  clientId: "test",
  domain: "test.example",
  audience: "test",
  apis: { catalogue: "https://test.example", loan: "", notification: "" },
};
function open(roles?: string[], path = "/") {
  auth.isAuthenticated = !!roles;
  auth.user = roles ? { sub: "sample", roles } : undefined;
  auth.getAccessTokenSilently.mockResolvedValue("stub");
  vi.stubGlobal("fetch", async () =>
    Response.json([
      {
        id: "1",
        modelId: "x",
        category: "tablet",
        brand: "Apple",
        model: "iPad",
        availableUnits: 0,
        totalUnits: 3,
      },
    ]),
  );
  render(
    <MemoryRouter initialEntries={[path]}>
      <App config={config} />
    </MemoryRouter>,
  );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("hides stock for visitors and starts login", async () => {
  open();
  fireEvent.click(await screen.findByText("Sign in to see availability"));
  expect(auth.loginWithRedirect).toHaveBeenCalled();
  expect(screen.queryByText("Out of stock")).toBeNull();
});
it("distinguishes zero stock and signs out", async () => {
  open(["student"]);
  await screen.findByText("Out of stock");
  fireEvent.click(screen.getByLabelText("Sign out"));
  expect(auth.logout).toHaveBeenCalled();
});
it.each(["staff", "student"])("allows the matching %s route", async (role) => {
  open([role], "/" + role);
  expect(screen.getByRole("heading").textContent).toContain(
    role === "staff" ? "Staff Dashboard" : "Student profile",
  );
});
it.each([["student"], ["unknown"], [undefined]])(
  "blocks staff navigation for %s",
  async (role) => {
    open(role ? [role] : undefined, "/staff");
    await screen.findByText("iPad");
    expect(screen.queryByText("Staff Dashboard")).toBeNull();
  },
);
it("recognises a student role provided only on the access token", async () => {
  auth.isAuthenticated = true;
  auth.user = { sub: "test" };
  auth.getAccessTokenSilently.mockResolvedValue(
    "stub." + btoa(JSON.stringify({ roles: ["student"] })) + ".stub",
  );
  vi.stubGlobal("fetch", async () => Response.json([]));
  render(
    <MemoryRouter initialEntries={["/student"]}>
      <App config={config} />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "Student profile" });
});

it.each(
  [undefined, ["staff"], ["student", "staff"], []].map((roles) => ({ roles })),
)("blocks direct My Loans access for $roles", async ({ roles }) => {
  open(roles, "/my-loans");
  const spy = vi.spyOn(globalThis, "fetch");
  await screen.findByText("iPad");
  expect(screen.queryByText("My Loans")).toBeNull();
  expect(spy.mock.calls.some(([url]) => url === "/loans")).toBe(false);
  spy.mockRestore();
});

const loan = {
  id: "1",
  modelId: "ipad-air",
  deviceId: "ipad-air-01",
  status: "RESERVED",
  reservedAt: "2026-12-20T10:00:00Z",
  dueDate: "2026-12-22T10:00:00Z",
  collectedAt: null,
  returnedAt: null,
};

async function showLoans(...responses: Response[]) {
  open(["student"]);
  await screen.findByText("iPad");
  const fetch = vi.fn(async (url: string) =>
    url.endsWith("/devices")
      ? Response.json([
          { modelId: "ipad-air", brand: "Apple", model: "iPad Air" },
        ])
      : responses.shift(),
  );
  vi.stubGlobal("fetch", fetch);
  fireEvent.click(screen.getByRole("link", { name: "My Loans" }));
  return fetch;
}

it("shows the student's loans with dates and refreshes the list", async () => {
  const collected = {
    ...loan,
    id: "2",
    status: "COLLECTED",
    collectedAt: "2026-12-20T11:00:00Z",
  };
  const returned = {
    ...collected,
    id: "3",
    status: "RETURNED",
    returnedAt: "2026-12-21T11:00:00Z",
  };
  const fetch = await showLoans(
    Response.json([loan, collected, returned]),
    Response.json([]),
  );
  await screen.findByText("Reserved");
  expect(fetch).toHaveBeenCalledWith(
    "/loans",
    expect.objectContaining({
      method: "GET",
      cache: "no-store",
      headers: expect.any(Headers),
    }),
  );
  expect(
    screen.getByRole("region", { name: "Active loans" }).textContent,
  ).toContain("Collected");
  const history = screen.getByRole("region", { name: "Loan history" });
  expect(history.textContent).toContain("Returned");
  expect(history.textContent).toContain("Apple iPad Air");
  expect(history.textContent).toContain("Device ipad-air-01");
  expect(
    Array.from(history.querySelectorAll("time"), (t) => t.dateTime),
  ).toEqual([
    loan.reservedAt,
    collected.collectedAt,
    returned.returnedAt,
    loan.dueDate,
  ]);
  fireEvent.click(screen.getByText("Refresh loans"));
  await screen.findByText(/no loans yet/);
  expect(screen.queryByText("Reserved")).toBeNull();
});

it.each([
  [401, /session has expired/],
  [403, /cannot access/],
  [503, /could not load/],
] as const)("recovers from HTTP %i", async (status, message) => {
  await showLoans(new Response(null, { status }), Response.json([loan]));
  expect((await screen.findByRole("alert")).textContent).toMatch(message);
  fireEvent.click(screen.getByText("Retry"));
  await screen.findByText("Reserved");
});

it("keeps loans visible by model ID if the catalogue fails", async () => {
  open(["student"]);
  await screen.findByText("iPad");
  vi.stubGlobal("fetch", async (url: string) =>
    url.endsWith("/devices")
      ? new Response(null, { status: 503 })
      : Response.json([loan]),
  );
  fireEvent.click(screen.getByText("My Loans"));
  await screen.findByText("ipad-air");
});

async function dashboard(...responses: Response[]) {
  open(["staff"]);
  await screen.findByText("iPad");
  const fetch = vi.fn(async (url: string) =>
    url.endsWith("/devices")
      ? Response.json([
          { modelId: loan.modelId, brand: "Apple", model: "iPad Air" },
        ])
      : responses.shift(),
  );
  vi.stubGlobal("fetch", fetch);
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
  fireEvent.click(screen.getByRole("link", { name: "Staff Dashboard" }));
  await screen.findByText("Refresh loans");
  return fetch;
}
afterEach(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
});

const collectedLoan = {
  ...loan,
  status: "COLLECTED",
  collectedAt: "2026-12-20T11:00:00Z",
};
const returnedLoan = {
  ...collectedLoan,
  status: "RETURNED",
  returnedAt: "2026-12-21T11:00:00Z",
};
it("confirms handovers, updates timestamps and removes completed actions", async () => {
  const fetch = await dashboard(
    Response.json([loan]),
    Response.json(collectedLoan),
    Response.json(returnedLoan),
  );
  fireEvent.click(await screen.findByText("Mark Collected"));
  fireEvent.click(screen.getByText("Cancel"));
  expect(fetch).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByText("Mark Collected"));
  fireEvent.click(screen.getByRole("button", { name: "Confirm collection" }));
  fireEvent.click(await screen.findByText("Mark Returned"));
  expect(
    screen.getByText("Collected on").nextElementSibling?.querySelector("time")
      ?.dateTime,
  ).toBe(collectedLoan.collectedAt);
  fireEvent.click(screen.getByRole("button", { name: "Confirm return" }));
  await screen.findByText("Returned on");
  expect(
    screen.getByRole("region", { name: "Recent returns" }).textContent,
  ).toContain("iPad Air");
  expect(screen.queryByText("Mark Returned")).toBeNull();
  for (const action of ["collect", "return"]) {
    expect(fetch).toHaveBeenCalledWith(
      "/loans/1/" + action,
      expect.objectContaining({ method: "PATCH", body: undefined }),
    );
  }
});
it("searches by reference and excludes cancelled bookings", async () => {
  await dashboard(
    Response.json([
      { ...loan, id: "abc123456789xyz" },
      { ...loan, id: "2", status: "CANCELLED" },
    ]),
  );
  await screen.findByText("ABC1234567");
  fireEvent.change(screen.getByLabelText("Search loans"), {
    target: { value: "nothing" },
  });
  expect(screen.queryByText("Mark Collected")).toBeNull();
  fireEvent.change(screen.getByLabelText("Search loans"), {
    target: { value: "ABC1234567" },
  });
  expect(screen.getByText("Mark Collected")).toBeTruthy();
  expect(screen.queryByText("Cancelled")).toBeNull();
});
it("refreshes a stale record on conflict without repeating the write", async () => {
  const fetch = await dashboard(
    Response.json([loan]),
    new Response(null, { status: 409 }),
    Response.json([collectedLoan]),
  );
  fireEvent.click(await screen.findByText("Mark Collected"));
  fireEvent.click(screen.getByRole("button", { name: "Confirm collection" }));
  await screen.findByText("Mark Returned");
  expect(screen.getByRole("alert").textContent).toMatch(/loan has changed/);
  expect(fetch).toHaveBeenCalledTimes(4);
});
it("keeps a pending release separate and lets staff retry the stock update", async () => {
  await dashboard(
    Response.json([collectedLoan]),
    new Response(null, { status: 503 }),
    Response.json([{ ...returnedLoan, releasePending: true }]),
    Response.json(returnedLoan),
  );
  fireEvent.click(await screen.findByText("Mark Returned"));
  fireEvent.click(screen.getByRole("button", { name: "Confirm return" }));
  fireEvent.click(await screen.findByText("Retry stock update"));
  fireEvent.click(screen.getByRole("button", { name: "Confirm retry" }));
  await screen.findByText(/Stock updated for/);
  expect(screen.queryByText("Retry stock update")).toBeNull();
});
it("shows an empty dashboard when no loans need attention", async () => {
  await dashboard(Response.json([]));
  await screen.findByText("No active loans or recent returns.");
});

it("requests verification for the current account and pauses retries", async () => {
  auth.isAuthenticated = true;
  auth.user = { sub: "auth0|test", roles: ["student"], email_verified: false };
  auth.getAccessTokenSilently.mockResolvedValue("stub");
  const fetcher = vi.fn(async () =>
    Response.json({ status: "queued" }, { status: 202 }),
  );
  vi.stubGlobal("fetch", fetcher);
  render(
    <MemoryRouter initialEntries={["/student"]}>
      <App config={config} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText("Resend verification email"));
  await screen.findByText(/Verification requested/);
  expect(fetcher).toHaveBeenCalledWith(
    "/account/verification-email",
    expect.objectContaining({ method: "POST", body: undefined }),
  );
  expect(
    (screen.getByText("Retry in a minute") as HTMLButtonElement).disabled,
  ).toBe(true);
});
