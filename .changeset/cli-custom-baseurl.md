---
"@vercel/sandbox": patch
"sandbox": minor
---

Support custom `VERCEL_SANDBOX_API_URL` endpoints in the `sandbox` CLI with strict credential isolation (never reading `VERCEL_AUTH_TOKEN`, `VERCEL_OIDC_TOKEN`, `VERCEL_TOKEN`, stored CLI logins, or DPoP auth headers, and accepting `--token`, `VERCEL_SANDBOX_API_TOKEN`, or unauthenticated requests) and optional team/project scope.
