---
"@vercel/sandbox": minor
"sandbox": minor
"@vercel/sandbox-mock": patch
---

Support snapshotting a running sandbox without stopping it. Pass `stop: false` to `sandbox.snapshot()` or `session.snapshot()` in the SDK, or run `sandbox snapshot <name>` in the CLI (`--stop` stops the sandbox after creating the snapshot).
