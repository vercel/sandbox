# sandbox-image-node

## 0.2.5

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

## 0.2.4

### Patch Changes

- Update Node.js 26 images to 26.15.1. ([#583](https://github.com/vercel/sandbox/pull/583))

- Refresh managed image pins: advance the Ubuntu package snapshot to 2026-12-18 ([#581](https://github.com/vercel/sandbox/pull/581))
  06:00 UTC, update Python 3.14/3.15 maintenance releases and source checksums,
  uv, GitHub CLI, Claude Code, Codex, Vercel CLI, and the dated Amazon Linux base.

## 0.2.3

### Patch Changes

- Refresh the Ubuntu snapshot to 20261215T060000Z and dated Arch Linux and Amazon Linux bases. Update pnpm, uv, pip, GitHub CLI, Claude Code, Codex, pi, fx, and Vercel CLI for security fixes and maintenance improvements. Retain the existing Python source pins after the newer releases failed an archive CLI security regression check. ([#556](https://github.com/vercel/sandbox/pull/556))

- Refresh the Ubuntu snapshot to 20261216T060000Z for security fixes, update uv, Claude Code, and Codex, and refresh the dated Amazon Linux image digest. Keep the existing Python source pins because both newer maintenance releases failed the archive CLI security check. ([#577](https://github.com/vercel/sandbox/pull/577))

## 0.2.2

### Patch Changes

- Update Node.js images to the December 2026 security releases. ([#557](https://github.com/vercel/sandbox/pull/557))

- Refresh the Ubuntu package snapshot to 20261207T060000Z, uv to 0.13.13, and Claude Code to 2.1.337 in the managed images that use them. ([#547](https://github.com/vercel/sandbox/pull/547))

- Refresh the Ubuntu package snapshot to 20261208T060000Z, the Arch Linux base image to base-20261206.0.635019, and Claude Code to 2.1.339. The Ubuntu snapshot includes security updates for Expat, Zstandard, Git LFS, and shadow. ([#552](https://github.com/vercel/sandbox/pull/552))

## 0.2.1

### Patch Changes

- Refresh Ubuntu's base image and package snapshot with Git, jq, Expat, ([#507](https://github.com/vercel/sandbox/pull/507))
  Kerberos, SQLite, rsync, and zip security fixes. Update Node.js 24 and 26,
  Arch and Amazon Linux base images, packaging, GitHub CLI, Claude Code,
  Codex, Pi, and fx within their existing release lines.

- Refresh the Ubuntu base digest and package snapshot with OpenSSL and ([#528](https://github.com/vercel/sandbox/pull/528))
  util-linux security fixes. Update the Amazon Linux 2023 base, uv, GitHub CLI,
  Claude Code, Codex, and Pi within their existing major lines, including uv
  ZIP validation hardening and Pi dependency security fixes.

## 0.2.0

### Minor Changes

- Publish each image for `linux/arm64` as well as `linux/amd64`, under the same tags. ([#491](https://github.com/vercel/sandbox/pull/491))

### Patch Changes

- Download Node.js, `gh`, and `fx` for a target architecture instead of naming x86 builds. ([#488](https://github.com/vercel/sandbox/pull/488))

- Refresh managed image snapshots, base images, Python runtimes, package managers, ([#481](https://github.com/vercel/sandbox/pull/481))
  and coding agents within their existing release lines, including security fixes.

## 0.1.4

### Patch Changes

- Pin image inputs in `docker-bake.hcl`: base images by digest, tools by exact version, and Ubuntu packages by an Ubuntu archive snapshot. ([#454](https://github.com/vercel/sandbox/pull/454))

- Refresh the Ubuntu base image digest and snapshot to 20261116T060000Z. Update ([#477](https://github.com/vercel/sandbox/pull/477))
  pnpm to 11.28.12, Claude Code to 2.1.325, Codex to 0.169.0, and fx to 0.0.17.
  Include pnpm registry hardening and bundled dependency cleanup (attributed to
  CVE-2026-84947 by pnpm's release notes), Claude Code response-decoding and
  permission hardening, Codex project-trust protections, and fx terminal and
  credential hardening. Keep Python versions unchanged.

- Refresh the Ubuntu snapshot for GNU C Library security fixes. Update uv, GitHub ([#471](https://github.com/vercel/sandbox/pull/471))
  CLI, Claude Code, Codex, and fx to their latest stable releases in the pinned
  major lines. Python versions remain unchanged.

## 0.1.3

### Patch Changes

- Add `curl` to the `node` and `python` images so common install scripts and HTTP calls work without installing it first. ([#463](https://github.com/vercel/sandbox/pull/463))

- Update Node.js images to the November 2026 security releases. ([#468](https://github.com/vercel/sandbox/pull/468))

## 0.1.2

### Patch Changes

- Update Node.js 22, 24, and 26 images to the latest security releases. Pin Node.js 24 in the universal image so builds use the patched release. ([#399](https://github.com/vercel/sandbox/pull/399))

## 0.1.1

### Patch Changes

- Pin exact Node.js versions during builds and publish exact-version image tags alongside the major-version tags. ([#279](https://github.com/vercel/sandbox/pull/279))

## 0.1.0

### Minor Changes

- Initial release of the `vercel/sandbox/*` images: `ubuntu` (base), `node` (22/24/26), `python` (3.14 with Git), `universal` (Node.js, Python, coding agents and utilities) and `arch` (with yay/AUR support). ([#276](https://github.com/vercel/sandbox/pull/276))
