import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";
import { setTokenProvider } from "./services/http";

declare const __NEON_AUTH_URL__: string;

export const neonAuthUrl = __NEON_AUTH_URL__;
export const neonAuthConfigured = typeof neonAuthUrl === "string" && neonAuthUrl.length > 0;

export const authClient = createAuthClient(
  neonAuthConfigured ? neonAuthUrl : "https://neon-auth-not-configured.invalid",
  { adapter: BetterAuthReactAdapter() }
);

// Le SDK récupère un JWT frais à chaque appel. Aucun token n'est stocké par l'application.
setTokenProvider(async () => {
  if (!neonAuthConfigured) return null;
  const { data } = await authClient.token();
  return typeof data?.token === "string" ? data.token : null;
});
