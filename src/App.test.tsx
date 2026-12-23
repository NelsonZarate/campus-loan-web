// @vitest-environment jsdom
import { vi, it, expect, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "./App";
const auth = vi.hoisted(() => ({
  user: undefined as undefined | { sub: string; roles?: string[] },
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
  expect(screen.queryByText("0 of 3 available")).toBeNull();
});
it("distinguishes zero stock and signs out", async () => {
  open(["student"]);
  await screen.findByText("0 of 3 available");
  fireEvent.click(screen.getByLabelText("Sign out"));
  expect(auth.logout).toHaveBeenCalled();
});
it.each(["staff", "student"])("allows the matching %s route", async (role) => {
  open([role], "/" + role);
  expect(screen.getByRole("heading").textContent).toMatch(/profile/);
});
it.each([["student"], ["unknown"], [undefined]])(
  "blocks staff navigation for %s",
  async (role) => {
    open(role ? [role] : undefined, "/staff");
    await screen.findByText("iPad");
    expect(screen.queryByText("Staff profile")).toBeNull();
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
