---
"sandbox": minor
"@vercel/sandbox": minor
---

Add `credentials: { aiGateway: true }` to `Sandbox.create` and `--credentials=ai-gateway` to `create`, `run`, and `sh`, so code in a sandbox can call Vercel AI Gateway as the sandbox's project with no API key inside the sandbox.
