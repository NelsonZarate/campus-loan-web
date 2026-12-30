import { createTabCache } from "./auth/tabCache";
import { createRoot } from "react-dom/client";
import { Auth0Provider } from "@auth0/auth0-react";
import { HashRouter } from "react-router-dom";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import { readConfig } from "./config/environment";
import App from "./App";
const root = createRoot(document.getElementById("root")!);
try {
  const config = readConfig(import.meta.env);
  root.render(
    <Auth0Provider
      cache={createTabCache()}
      domain={config.domain}
      clientId={config.clientId}
      authorizationParams={{
        redirect_uri: window.location.origin,
        audience: config.audience,
        scope: "openid profile email",
      }}
      onRedirectCallback={() =>
        window.history.replaceState({}, document.title, "/")
      }
    >
      <HashRouter>
        <App config={config} />
      </HashRouter>
    </Auth0Provider>,
  );
} catch {
  root.render(
    <main>
      <h1>Configuration required</h1>
      <p>Check the Auth0 and API settings in .env.local, then restart Vite.</p>
    </main>,
  );
}
