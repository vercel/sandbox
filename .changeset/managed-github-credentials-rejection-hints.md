---
"sandbox": patch
---

When the API refuses a request for GitHub credentials, `sandbox create`, `run`, and `sh` now say what to check: the repository name and the Vercel GitHub App installation, or the project's Bounds and the GitHub account. For a project that is not opted in, they say to contact Vercel Support.
