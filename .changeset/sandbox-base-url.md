---
"@vercel/sandbox": minor
---

Expose `baseUrl` option (and `VERCEL_SANDBOX_API_URL` fallback) on `Sandbox` and `Snapshot` API calls to target custom endpoints such as local sandbox daemons or proxies. Tokens for custom origins are treated as opaque (never refreshed via `@vercel/oidc` or populated from ambient `.vercel/` project links and CLI logins).
