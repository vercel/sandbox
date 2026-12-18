---
"@vercel/sandbox": patch
---

Limit sandbox resume requests to five minutes across retries by default. Passing an explicit `AbortSignal` keeps the caller in control of cancellation.
