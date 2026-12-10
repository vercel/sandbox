---
"@vercel/sandbox": minor
---

Support `VERCEL_SANDBOX_API_TOKEN` when targeting a custom Sandbox API endpoint via `baseUrl` or `VERCEL_SANDBOX_API_URL`, allowing local daemons to authenticate unmodified `@vercel/sandbox` apps without clobbering `VERCEL_OIDC_TOKEN` / `VERCEL_TOKEN` or triggering interactive Vercel login prompts.
