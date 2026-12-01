---
"@vercel/sandbox": minor
"sandbox": minor
---

Work in CI with the variables the Vercel CLI reads. When the `sandbox` CLI finds no other credential, it uses `VERCEL_TOKEN`, with the team from `VERCEL_ORG_ID` (or `VERCEL_TEAM_ID`) and the project from `VERCEL_PROJECT_ID`, and in CI it exits with an error instead of starting a login. The SDK reads the same three variables where it can't prompt for a login. Setups that authenticate today behave as before.
