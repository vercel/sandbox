---
"sandbox": minor
---

Add `--quiet` to `sandbox exec` and `sandbox run` to skip the command echo on stderr. When `run` creates a sandbox, `--quiet` also hides the creation summary, including the sandbox name on stdout. The command's own stdout, stderr, and exit code are unchanged. The default echo now uses stderr's color support and respects `NO_COLOR`.
