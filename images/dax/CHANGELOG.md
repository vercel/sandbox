# sandbox-image-dax

## 0.2.2

### Patch Changes

- Refresh the Ubuntu package snapshot to 2026-12-22 06:00 UTC, including the Kerberos ([#586](https://github.com/vercel/sandbox/pull/586))
  security updates. Update Claude Code to 2.1.355, pi to 1.11.0, fx to 0.0.21, and
  Vercel CLI to 69.7.0. Update Amazon Linux Git to 2.98.0, the Arch base image to its
  2026-12-20 tag, and yay-bin to 13.1.1. Retain Bun 1.4.5 after the 1.5.0
  compiled-worker compatibility check failed.

- Refresh the Ubuntu package snapshot to 2026-12-25 06:00 UTC, fixing ([#590](https://github.com/vercel/sandbox/pull/590))
  CVE-2026-154165 in Expat, CVE-2026-119252 in Error.pm, and CVE-2026-146837,
  CVE-2026-146838, and CVE-2026-148716 in glibc. Update Claude Code to 2.1.358,
  Codex to 0.180.0, and Vercel CLI to 69.10.0. Retain Bun 1.4.5 after the
  Bun 1.5.0 compiled eval-worker compatibility check failed.

## 0.2.1

### Patch Changes

- Refresh managed image pins: advance the Ubuntu package snapshot to 2026-12-18 ([#581](https://github.com/vercel/sandbox/pull/581))
  06:00 UTC, update Python 3.14/3.15 maintenance releases and source checksums,
  uv, GitHub CLI, Claude Code, Codex, Vercel CLI, and the dated Amazon Linux base.

## 0.2.0

### Minor Changes

- Add the `dax` sandbox image. ([#576](https://github.com/vercel/sandbox/pull/576))

### Patch Changes

- Refresh the Ubuntu snapshot to 20261216T060000Z for security fixes, update uv, Claude Code, and Codex, and refresh the dated Amazon Linux image digest. Keep the existing Python source pins because both newer maintenance releases failed the archive CLI security check. ([#577](https://github.com/vercel/sandbox/pull/577))
