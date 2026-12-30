import "./check-web-env.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";

const {
  AZURE_WEB_URL: site,
  VITE_CATALOGUE_API_URL: catalogue,
  VITE_LOAN_API_URL: loan,
  VITE_NOTIFICATION_API_URL: notification,
} = process.env;
const expected = await readFile("dist/index.html", "utf8");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  // Preview only intercepts the static files. API calls still use the real site origin.
  if (process.argv.includes("--preview")) {
    await page.route(site + "/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      const file = resolve("dist", path === "/" ? "index.html" : path.slice(1));
      if (!file.startsWith(resolve("dist") + sep)) return route.abort();
      return route.fulfill({ path: file });
    });
  }
  const [devices, document] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url() === catalogue + "/devices" && r.request().method() === "GET",
    ),
    page.goto(site + "/"),
  ]);
  assert.equal(document.status(), 200);
  assert(
    (await document.text()) === expected,
    "Published index does not match the build",
  );
  assert.equal(devices.status(), 200);
  const items = await devices.json();
  assert(
    Array.isArray(items) && items.length > 0,
    "Missing catalogue seed data",
  );
  assert(
    items.every((d) => !("availableUnits" in d || "totalUnits" in d)),
    "Stock disclosed to visitor",
  );
  await page
    .getByRole("region", { name: "Device catalogue" })
    .locator("article")
    .first()
    .waitFor();
  console.log("Catalogue rendered without stock:", items.length, "models");
  for (const [url, method] of [
    [loan + "/loans", "GET"],
    [notification + "/waitlist", "POST"],
  ]) {
    const result = await page.evaluate(
      async ({ url, method }) => {
        const response = await fetch(url, {
          method,
          headers: { "x-correlation-id": crypto.randomUUID() },
          redirect: "error",
        });
        return {
          status: response.status,
          challenge: (await response.json()).error,
        };
      },
      { url, method },
    );
    assert.equal(result.status, 401);
    assert.match(result.challenge, /^unauthori[sz]ed$/i);
    console.log(method, url, 401);
  }
  await page.reload();
  await page.locator("article").first().waitFor();
  console.log("Reload passed");
} finally {
  await browser.close();
}
