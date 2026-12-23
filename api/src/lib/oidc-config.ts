// #998: single sign-on through an OpenID Connect provider, off unless the
// three settings are given.

export interface OidcConfig {
  issuer: URL;
  clientId: string;
  clientSecret: string;
  /** Shown on the button: "Sign in with <name>". */
  name: string;
}

export function oidcConfig(env: NodeJS.ProcessEnv = process.env): OidcConfig | null {
  const issuer = env.OIDC_ISSUER_URL?.trim();
  const clientId = env.OIDC_CLIENT_ID?.trim();
  const clientSecret = env.OIDC_CLIENT_SECRET?.trim();
  if (!issuer || !clientId || !clientSecret) return null;
  let url: URL;
  try {
    url = new URL(issuer);
  } catch {
    console.warn('[oidc] OIDC_ISSUER_URL is not a URL: single sign-on stays off');
    return null;
  }
  // The client secret and the sign-in go to this address.
  if (url.protocol !== 'https:' && !(env.NODE_ENV !== 'production' && url.protocol === 'http:')) {
    console.warn('[oidc] OIDC_ISSUER_URL must be https: single sign-on stays off');
    return null;
  }
  return { issuer: url, clientId, clientSecret, name: env.OIDC_PROVIDER_NAME?.trim() || 'SSO' };
}
