---
"@vercel/sandbox": patch
---

Allow `VERCEL_TOKEN` (with `VERCEL_ORG_ID` or `VERCEL_TEAM_ID`, and `VERCEL_PROJECT_ID`) to authenticate in interactive terminals as well as non-interactive/CI environments, including when targeting a custom `baseUrl` or `VERCEL_SANDBOX_API_URL`.
