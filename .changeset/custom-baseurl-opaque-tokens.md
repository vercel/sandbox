---
"@vercel/sandbox": patch
---

Treat tokens sent to a custom `baseUrl` (or `VERCEL_SANDBOX_API_URL`) as opaque and never silently refresh them via `@vercel/oidc` or discover ambient Vercel credentials from `.vercel/` project links and on-disk OIDC token caches.
