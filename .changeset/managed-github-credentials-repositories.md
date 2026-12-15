---
"@vercel/sandbox": patch
"sandbox": patch
---

Make `repositories` optional in GitHub credentials. In `Sandbox.create`, it defaults to the repository identified in `source.url`. The CLI accepts the same format in `--credentials-file`.
