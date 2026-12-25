---
"sandbox-image-ubuntu": patch
"sandbox-image-node": patch
"sandbox-image-python": patch
"sandbox-image-universal": patch
"sandbox-image-dax": patch
---

Refresh the Ubuntu package snapshot to 2026-12-25 06:00 UTC, fixing
CVE-2026-154165 in Expat, CVE-2026-119252 in Error.pm, and CVE-2026-146837,
CVE-2026-146838, and CVE-2026-148716 in glibc. Update Claude Code to 2.1.358,
Codex to 0.180.0, and Vercel CLI to 69.10.0. Retain Bun 1.4.5 after the
Bun 1.5.0 compiled eval-worker compatibility check failed.
