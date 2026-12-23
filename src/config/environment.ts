function apiUrl(value: string) {
  const url = new URL(value);
  if (
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      )) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("Invalid API URL");
  return url.href.replace(/\/$/, "");
}
export function readConfig(env: ImportMetaEnv) {
  const domain = env.VITE_AUTH0_DOMAIN?.trim();
  const clientId = env.VITE_AUTH0_CLIENT_ID?.trim();
  const audience = env.VITE_AUTH0_AUDIENCE?.trim();
  if (!domain || !/^[\w.-]+$/.test(domain) || !clientId || !audience)
    throw Error("Check Auth0 settings");
  return {
    domain,
    clientId,
    audience,
    claim: env.VITE_AUTH0_ROLES_CLAIM || audience.replace(/\/$/, "") + "/roles",
    apis: {
      catalogue: apiUrl(env.VITE_CATALOGUE_API_URL),
      loan: apiUrl(env.VITE_LOAN_API_URL),
      notification: apiUrl(env.VITE_NOTIFICATION_API_URL),
    },
  };
}
export type Config = ReturnType<typeof readConfig>;
