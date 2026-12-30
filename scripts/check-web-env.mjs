import assert from "node:assert/strict";

const env = process.env;
const stage = { test: "test", staging: "staging", production: "prod" }[
  env.TARGET
];
assert(stage, "Invalid deployment target");
const account = env.AZURE_STORAGE_ACCOUNT_NAME;
assert(
  new RegExp("^stweb" + stage + "g[0-9]+$").test(account),
  "Unexpected storage account",
);
const site = new URL(env.AZURE_WEB_URL);
assert(
  site.origin === env.AZURE_WEB_URL &&
    site.protocol === "https:" &&
    site.hostname.startsWith(account + ".") &&
    site.hostname.endsWith(".web.core.windows.net"),
  "Expected the static website origin for this account",
);
assert(
  /^[a-z0-9.-]+$/i.test(env.VITE_AUTH0_DOMAIN || ""),
  "Invalid Auth0 domain",
);
assert(
  env.VITE_AUTH0_CLIENT_ID?.trim() && env.VITE_AUTH0_AUDIENCE?.trim(),
  "Missing Auth0 SPA settings",
);

const suffix = account.slice("stweb".length + stage.length);
for (const [service, app] of Object.entries({
  CATALOGUE: "cat",
  LOAN: "loan",
  NOTIFICATION: "notif",
})) {
  const name = "VITE_" + service + "_API_URL";
  assert(
    env[name] ===
      "https://func-" +
        app +
        "-" +
        stage +
        "-" +
        suffix +
        ".azurewebsites.net/api",
    name + " must point to the matching environment",
  );
}
