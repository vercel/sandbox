# sandbox-image-arch

## 0.1.5

### Patch Changes

- Refresh the Ubuntu package snapshot to 2026-12-22 06:00 UTC, including the Kerberos ([#586](https://github.com/vercel/sandbox/pull/586))
  security updates. Update Claude Code to 2.1.355, pi to 1.11.0, fx to 0.0.21, and
  Vercel CLI to 69.7.0. Update Amazon Linux Git to 2.98.0, the Arch base image to its
  2026-12-20 tag, and yay-bin to 13.1.1. Retain Bun 1.4.5 after the 1.5.0
  compiled-worker compatibility check failed.

## 0.1.4

### Patch Changes

- Refresh the Ubuntu snapshot to 20261215T060000Z and dated Arch Linux and Amazon Linux bases. Update pnpm, uv, pip, GitHub CLI, Claude Code, Codex, pi, fx, and Vercel CLI for security fixes and maintenance improvements. Retain the existing Python source pins after the newer releases failed an archive CLI security regression check. ([#556](https://github.com/vercel/sandbox/pull/556))

## 0.1.3

### Patch Changes

- Refresh the Ubuntu package snapshot to 20261208T060000Z, the Arch Linux base image to base-20261206.0.635019, and Claude Code to 2.1.339. The Ubuntu snapshot includes security updates for Expat, Zstandard, Git LFS, and shadow. ([#552](https://github.com/vercel/sandbox/pull/552))

## 0.1.2

### Patch Changes

- Refresh Ubuntu's base image and package snapshot with Git, jq, Expat, ([#507](https://github.com/vercel/sandbox/pull/507))
  Kerberos, SQLite, rsync, and zip security fixes. Update Node.js 24 and 26,
  Arch and Amazon Linux base images, packaging, GitHub CLI, Claude Code,
  Codex, Pi, and fx within their existing release lines.

## 0.1.1

### Patch Changes

- Pin image inputs in `docker-bake.hcl`: base images by digest, tools by exact version, and Ubuntu packages by an Ubuntu archive snapshot. ([#454](https://github.com/vercel/sandbox/pull/454))

## 0.1.0

### Minor Changes

- Initial release of the `vercel/sandbox/*` images: `ubuntu` (base), `node` (22/24/26), `python` (3.14 with Git), `universal` (Node.js, Python, coding agents and utilities) and `arch` (with yay/AUR support). ([#276](https://github.com/vercel/sandbox/pull/276))
