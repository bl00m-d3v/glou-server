import * as oidc from 'openid-client';
import { prisma } from '../lib/prisma';
import type { OidcConfig } from '../lib/oidc-config';

/** What the callback needs back from the request that started the sign-in. */
export interface OidcTransaction {
  state: string;
  nonce: string;
  verifier: string;
}

export interface OidcIdentity {
  /** "<issuer> <subject>". */
  subject: string;
  email: string | null;
  emailVerified: boolean;
}

let cached: { key: string; configuration: Promise<oidc.Configuration> } | null = null;

/** The provider's metadata, discovered once; a failed discovery is retried. */
function discover(config: OidcConfig): Promise<oidc.Configuration> {
  const key = `${config.issuer.href} ${config.clientId} ${config.clientSecret}`;
  if (cached?.key !== key) {
    const configuration = oidc.discovery(
      config.issuer, config.clientId, config.clientSecret, undefined,
      // Only reachable outside production (oidc-config.ts).
      config.issuer.protocol === 'http:' ? { execute: [oidc.allowInsecureRequests] } : undefined,
    );
    cached = { key, configuration };
    configuration.catch(() => { cached = null; });
  }
  return cached.configuration;
}

export const oidcService = {
  async start(config: OidcConfig, redirectUri: string): Promise<{ url: URL; transaction: OidcTransaction }> {
    const configuration = await discover(config);
    const transaction: OidcTransaction = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      verifier: oidc.randomPKCECodeVerifier(),
    };
    const url = oidc.buildAuthorizationUrl(configuration, {
      redirect_uri: redirectUri,
      scope: 'openid email',
      state: transaction.state,
      nonce: transaction.nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(transaction.verifier),
      code_challenge_method: 'S256',
    });
    return { url, transaction };
  },

  /** Exchanges the code; openid-client checks state, nonce, issuer, audience and expiry. */
  async finish(config: OidcConfig, callbackUrl: URL, transaction: OidcTransaction): Promise<OidcIdentity> {
    const configuration = await discover(config);
    const tokens = await oidc.authorizationCodeGrant(configuration, callbackUrl, {
      pkceCodeVerifier: transaction.verifier,
      expectedState: transaction.state,
      expectedNonce: transaction.nonce,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    if (!claims) throw new Error('OIDC_NO_ID_TOKEN');
    let email = claims.email;
    let verified = claims.email_verified;
    // Some providers only give the address at the userinfo endpoint.
    if (typeof email !== 'string') {
      const info = await oidc.fetchUserInfo(configuration, tokens.access_token, claims.sub);
      email = info.email;
      verified = info.email_verified;
    }
    return {
      subject: `${claims.iss} ${claims.sub}`,
      email: typeof email === 'string' ? email : null,
      emailVerified: verified === true,
    };
  },

  /**
   * The member a provider account signs in: the one it is linked to, else
   * (first time) the one whose e-mail it has verified. Never creates an
   * account. Null when there is none.
   */
  async memberFor(identity: OidcIdentity): Promise<string | null> {
    const linked = await prisma.user.findUnique({ where: { oidcSubject: identity.subject }, select: { id: true, isActive: true } });
    if (linked) return linked.isActive ? linked.id : null;
    if (!identity.email || !identity.emailVerified) return null;
    const matches = await prisma.user.findMany({
      where: { email: { equals: identity.email, mode: 'insensitive' } },
      select: { id: true, isActive: true },
      take: 2,
    });
    if (matches.length !== 1 || !matches[0].isActive) return null;
    // Conditional: an account already linked to another provider account keeps it.
    const { count } = await prisma.user.updateMany({
      where: { id: matches[0].id, oidcSubject: null },
      data: { oidcSubject: identity.subject },
    });
    return count === 1 ? matches[0].id : null;
  },
};
