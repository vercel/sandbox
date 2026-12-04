---
"sandbox": minor
---

`--credentials=github` on `create`, `run`, and `sh` now finds the GitHub repository of the current directory (experimental), so `--credentials-github-repository` is only needed to name a different one. The repository is cloned into the sandbox with the default access, and `--credentials-github-actions` and `--credentials-github-act-as` change that request. When a request is not approved, the CLI prints the command that states it in full, so you can edit and rerun it.
