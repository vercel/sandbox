# sandbox-image-dax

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
