---
"@vercel/sandbox": minor
---

Enforce strict credential isolation on custom `baseUrl` / `VERCEL_SANDBOX_API_URL` endpoints (never reading ambient `VERCEL_OIDC_TOKEN` or `VERCEL_TOKEN`), add `VERCEL_SANDBOX_API_TOKEN` for custom Sandbox API endpoints, and make `teamId` and `projectId` optional on custom `baseUrl` calls.
