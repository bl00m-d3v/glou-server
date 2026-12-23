# Read-only members, external sign-in and AI assistants

## Read-only members
In **Administration → Members**, the eye button makes a member read-only; the pencil button gives the rights back. Your password is asked again.

A read-only member sees the cellar but cannot add, change or delete anything, and no price or value is sent to them. They keep control of their own account (password, two-factor, language). Their guest share links are revoked. An administrator cannot be made read-only.

## Sign in with an external account (OpenID Connect)
Off by default. Declare a client at your provider with the redirect address `<APP_URL>/api/auth/oidc/callback`, then set in `.env`:

```
OIDC_ISSUER_URL=https://auth.example.org/application/o/glou/
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OIDC_PROVIDER_NAME=Authentik
```

The issuer must use `https` in production. Restart the `api` container.

* No account is ever created: invite the person first, with the same e-mail address as at the provider.
* The first time, the account is linked through the e-mail address, which the provider must mark as verified. After that, the provider's identifier is used.
* An account with two-factor still types its code, even on a trusted device.
* Password sign-in stays available.

## AI assistants
Off by default. An administrator switches it on in **Administration → System Configuration → Access**. Each member then creates a token in **Profile → Connect your AI assistant** (password, and two-factor code if on). The token is shown once. There is one per member; changing or resetting the password, or deactivating the account, revokes it.

* MCP (streamable HTTP): `<APP_URL>/api/mcp`, header `Authorization: Bearer <token>`.
* Plain HTTP: `POST <APP_URL>/api/assistant/v1/tools/<name>`, described by `<APP_URL>/api/assistant/v1/openapi.json`.

The assistant can search bottles and cellars, read statistics, suggest what to open, record a drunk bottle, add a bottle, a tasting note or a wish. It cannot delete. A read-only member's assistant only reads, without prices. Every call is written to the audit log.

> [!WARNING]
> What the assistant reads is sent to whoever runs that assistant. Give a token only to a service you trust with your cellar.
