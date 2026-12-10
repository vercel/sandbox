# sandbox-image-al-node

## 1.0.6

### Patch Changes

- Update Node.js images to the December 2026 security releases. ([#557](https://github.com/vercel/sandbox/pull/557))

## 1.0.5

### Patch Changes

- Refresh Ubuntu's base image and package snapshot with Git, jq, Expat, ([#507](https://github.com/vercel/sandbox/pull/507))
  Kerberos, SQLite, rsync, and zip security fixes. Update Node.js 24 and 26,
  Arch and Amazon Linux base images, packaging, GitHub CLI, Claude Code,
  Codex, Pi, and fx within their existing release lines.

- Refresh the Ubuntu base digest and package snapshot with OpenSSL and ([#528](https://github.com/vercel/sandbox/pull/528))
  util-linux security fixes. Update the Amazon Linux 2023 base, uv, GitHub CLI,
  Claude Code, Codex, and Pi within their existing major lines, including uv
  ZIP validation hardening and Pi dependency security fixes.

## 1.0.4

### Patch Changes

- Update Git to 2.56.1 in the Amazon Linux images and add the Rust toolchain to the Git build stage. ([#503](https://github.com/vercel/sandbox/pull/503))

- Refresh managed image snapshots, base images, Python runtimes, package managers, ([#481](https://github.com/vercel/sandbox/pull/481))
  and coding agents within their existing release lines, including security fixes.

## 1.0.3

### Patch Changes

- Pin image inputs in `docker-bake.hcl`: base images by digest, tools by exact version, and Ubuntu packages by an Ubuntu archive snapshot. ([#454](https://github.com/vercel/sandbox/pull/454))

## 1.0.2

### Patch Changes

- Update Node.js images to the November 2026 security releases. ([#468](https://github.com/vercel/sandbox/pull/468))

## 1.0.1

### Patch Changes

- Update Node.js 22, 24, and 26 images to the latest security releases. Pin Node.js 24 in the universal image so builds use the patched release. ([#399](https://github.com/vercel/sandbox/pull/399))

## 1.0.0

### Major Changes

- Open source Amazon Linux legacy runtime images ([#313](https://github.com/vercel/sandbox/pull/313))
