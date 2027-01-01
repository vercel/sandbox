---
"sandbox-image-ubuntu": patch
"sandbox-image-node": patch
"sandbox-image-python": patch
"sandbox-image-universal": patch
"sandbox-image-dax": patch
"sandbox-image-arch": patch
"sandbox-image-al-base": patch
"sandbox-image-al-node": patch
"sandbox-image-al-python": patch
---

Refresh the Ubuntu package snapshot to 2027-01-01 06:00 UTC, fixing
CVE-2026-155025 and CVE-2026-155918 in Sudo and CVE-2026-154739 and
CVE-2026-154740 in SQLite, and CVE-2026-85977 and CVE-2026-85231 in libtirpc. Update pnpm to 11.29.2 and Amazon Linux pnpm
to 10.34.11, including release-key trust hardening and dependency security
fixes. Update pi to 1.12.0 (CVE-2026-137201) and Vercel CLI to 69.12.0.
Update the Amazon Linux 2023 base to 2023.12.20261219.0
(CVE-2026-141596 in Expat) and the Arch base to base-20261227.0.654923.
Retain Bun 1.4.5 after the Bun 1.5.0 TOML formatter compatibility check failed.
