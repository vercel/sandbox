---
"@vercel/sandbox": patch
---

Correct the TSDoc of `Sandbox.get()` and `sandbox.getCommand()`: `get()` does not resume by default, and `getCommand()` gets a command by ID and resumes if needed.
