---
"@vercel/sandbox": patch
---

`Sandbox.create` and `sandbox.fork()` no longer retry after a network error or a 5xx response, because the first request may already have created a sandbox. They still retry a rate limited (429) request, which creates nothing.
