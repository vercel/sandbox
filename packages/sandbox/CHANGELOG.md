# sandbox

## 5.4.2

### Patch Changes

- Update `@vercel/oidc` to 6.0.7 and `@vercel/detect-agent` to 2.0.2, and require `@vercel/drives` 1.3.2 or later, so `@vercel/sandbox` installs under pnpm's `trustPolicy: no-downgrade` without exemptions. ([#589](https://github.com/vercel/sandbox/pull/589))

- Updated dependencies [[`902dfcf9cf31f4968b59100e36ce42c6d8920447`](https://github.com/vercel/sandbox/commit/902dfcf9cf31f4968b59100e36ce42c6d8920447), [`89b884dd887927062db4876b8165564ce9d027e7`](https://github.com/vercel/sandbox/commit/89b884dd887927062db4876b8165564ce9d027e7)]:
  - @vercel/sandbox@5.4.2

## 5.4.1

### Patch Changes

- Update `@vercel/oidc` to 6.0.3 so the Sandbox SDK and CLI can refresh local project tokens with a DPoP login. ([#578](https://github.com/vercel/sandbox/pull/578))

- Updated dependencies [[`de9d24c95552887fae7ddea360801d85c6490f29`](https://github.com/vercel/sandbox/commit/de9d24c95552887fae7ddea360801d85c6490f29), [`03b86f281d2c568f0db78a81b1554445fe3b3593`](https://github.com/vercel/sandbox/commit/03b86f281d2c568f0db78a81b1554445fe3b3593)]:
  - @vercel/sandbox@5.4.1

## 5.4.0

### Minor Changes

- Add experimental managed GitHub credentials to `create`, `run`, and `sh`. `--credentials=github --credentials-github-repository OWNER/REPOSITORY` clones the repository into the sandbox and lets it use Git and the GitHub API there, with no GitHub token inside the sandbox. `--credentials-github-actions` replaces the default actions, and `--credentials-github-act-as` chooses the GitHub account. `--credentials-file <FILE>` (use `-` for stdin) reads the whole credentials request as JSON in the SDK's `credentials` shape, for requests such as several repositories. ([#486](https://github.com/vercel/sandbox/pull/486))

- `--credentials=github` on `create`, `run`, and `sh` now finds the GitHub repository of the current directory (experimental), so `--credentials-github-repository` is only needed to name a different one. The repository is cloned into the sandbox with the default access, and `--credentials-github-actions` and `--credentials-github-act-as` change that request. ([#494](https://github.com/vercel/sandbox/pull/494))

- Add `--quiet` to `sandbox exec` and `sandbox run` to skip the command echo on stderr. When `run` creates a sandbox, `--quiet` also hides the creation summary, including the sandbox name on stdout. The command's own stdout, stderr, and exit code are unchanged. The default echo now uses stderr's color support and respects `NO_COLOR`. ([#570](https://github.com/vercel/sandbox/pull/570))

### Patch Changes

- When the API refuses a request for GitHub credentials, `sandbox create`, `run`, and `sh` now say what to check: the repository name and the Vercel GitHub App installation, or the project's Bounds and the GitHub account. ([#526](https://github.com/vercel/sandbox/pull/526))

- Make `repositories` optional in GitHub credentials. In `Sandbox.create`, it defaults to the repository identified in `source.url`. The CLI accepts the same format in `--credentials-file`. ([#573](https://github.com/vercel/sandbox/pull/573))

- The hint shown when `--network-policy-file -` is used at a terminal now says "Pipe the network policy in". ([#527](https://github.com/vercel/sandbox/pull/527))

- Update `chalk` to 6.0.1. ([#534](https://github.com/vercel/sandbox/pull/534))

- Updated dependencies [[`eee04ebf01a6b75d79d84857b57a5656156ff244`](https://github.com/vercel/sandbox/commit/eee04ebf01a6b75d79d84857b57a5656156ff244), [`26840f6fa2d000fd84145eea67705b9864bbb62e`](https://github.com/vercel/sandbox/commit/26840f6fa2d000fd84145eea67705b9864bbb62e), [`ce2cc84439df857be9921d9610f53634051b606d`](https://github.com/vercel/sandbox/commit/ce2cc84439df857be9921d9610f53634051b606d), [`634b15dd5cc6538889ded07ab046d138ede14a09`](https://github.com/vercel/sandbox/commit/634b15dd5cc6538889ded07ab046d138ede14a09), [`910717fd47d3bd8f013913372ffa58ad4ab071f7`](https://github.com/vercel/sandbox/commit/910717fd47d3bd8f013913372ffa58ad4ab071f7)]:
  - @vercel/sandbox@5.4.0

## 5.3.1

### Patch Changes

- Updated dependencies [[`314e0ec109416135f344581b3ad1ec17ab1b17d7`](https://github.com/vercel/sandbox/commit/314e0ec109416135f344581b3ad1ec17ab1b17d7), [`751ba8854fe85f38021f89c01470997c211dbe64`](https://github.com/vercel/sandbox/commit/751ba8854fe85f38021f89c01470997c211dbe64)]:
  - @vercel/sandbox@5.3.1

## 5.3.0

### Minor Changes

- Add `credentials: { aiGateway: true }` to `Sandbox.create` and `--credentials=ai-gateway` to `create`, `run`, and `sh`, so code in a sandbox can call Vercel AI Gateway as the sandbox's project with no API key inside the sandbox. ([#539](https://github.com/vercel/sandbox/pull/539))

- Add `sandbox.credentials`, the Vercel managed credentials a sandbox has configured, and show them as a "Credentials" row in `sandbox config list`. ([#560](https://github.com/vercel/sandbox/pull/560))

### Patch Changes

- Stream file uploads in `sandbox cp` to reduce memory use and support streamed uploads in the sandbox mock. ([#549](https://github.com/vercel/sandbox/pull/549))

- Updated dependencies [[`04c2f225ba4daaeac70f535baefc253277021044`](https://github.com/vercel/sandbox/commit/04c2f225ba4daaeac70f535baefc253277021044), [`83a53f4a2537b3b8afcda1742b2883a0e24d234e`](https://github.com/vercel/sandbox/commit/83a53f4a2537b3b8afcda1742b2883a0e24d234e), [`c5a61f02715e299a5c742f49050ce35cb560b529`](https://github.com/vercel/sandbox/commit/c5a61f02715e299a5c742f49050ce35cb560b529), [`83a53f4a2537b3b8afcda1742b2883a0e24d234e`](https://github.com/vercel/sandbox/commit/83a53f4a2537b3b8afcda1742b2883a0e24d234e)]:
  - @vercel/sandbox@5.3.0

## 5.2.0

### Minor Changes

- When the `sandbox` CLI finds no other credential, it uses `VERCEL_TOKEN`, with the team from `VERCEL_ORG_ID` (or `VERCEL_TEAM_ID`) and the project from `VERCEL_PROJECT_ID`, and in CI it exits with an error instead of starting a login. The SDK reads the same three variables where it can't prompt for a login. Setups that authenticate today behave as before. ([#522](https://github.com/vercel/sandbox/pull/522))

- Add support for mounting long-lived, read-only named drives snapshots. ([#529](https://github.com/vercel/sandbox/pull/529))

  Use `--mount <drive>:</path>:snapshot=<name>` to mount a named drive snapshot after creating it with `vercel drives snapshot <drive>`.

### Patch Changes

- Updated dependencies [[`39f1053ce21e2fad11d39fbfe1ed15ff5db7168c`](https://github.com/vercel/sandbox/commit/39f1053ce21e2fad11d39fbfe1ed15ff5db7168c), [`31b36ca0179c7d8387fdfb2a0e295c10d19643c8`](https://github.com/vercel/sandbox/commit/31b36ca0179c7d8387fdfb2a0e295c10d19643c8)]:
  - @vercel/sandbox@5.2.0

## 5.1.0

### Minor Changes

- Add `architecture` to `Sandbox.create` and `--architecture` to `create`, `run`, and `sh`, to choose `amd64` or `arm64` for a sandbox. `sandbox.architecture` reports the architecture a sandbox runs on, and `sandbox ls` shows it in an `ARCH` column. ([#490](https://github.com/vercel/sandbox/pull/490))

### Patch Changes

- Update `@vercel/detect-agent` to 1.2.7. ([#475](https://github.com/vercel/sandbox/pull/475))

- Bump listr2 to 11.4.1. ([#472](https://github.com/vercel/sandbox/pull/472))

- Updated dependencies [[`a6f070c49152e102971784bbf09244cc0b729f8c`](https://github.com/vercel/sandbox/commit/a6f070c49152e102971784bbf09244cc0b729f8c), [`17d9e55969707cd8843052202381deeef551e9c1`](https://github.com/vercel/sandbox/commit/17d9e55969707cd8843052202381deeef551e9c1), [`e95861103334a9181bc8e08cab72629ac53834b6`](https://github.com/vercel/sandbox/commit/e95861103334a9181bc8e08cab72629ac53834b6), [`a6f070c49152e102971784bbf09244cc0b729f8c`](https://github.com/vercel/sandbox/commit/a6f070c49152e102971784bbf09244cc0b729f8c)]:
  - @vercel/sandbox@5.1.0

## 5.0.0

### Major Changes

- Remove the deprecated `runtime` option from the SDK and the `--runtime` flag from the CLI. Sandboxes are now always created from an image. Sandboxes that set neither `image` nor `source` keep using `vercel/sandbox/universal`. ([#508](https://github.com/vercel/sandbox/pull/508))

  Replace `runtime` with `image`. Choose an `al-` tag to keep Amazon Linux 2023, or choose the Ubuntu image:

  - `node22`: `vercel/sandbox/node:al-22` (Amazon Linux) or `vercel/sandbox/node:22` (Ubuntu).
  - `node24`: `vercel/sandbox/node:al-24` (Amazon Linux) or `vercel/sandbox/node:24` (Ubuntu).
  - `node26`: `vercel/sandbox/node:al-26` (Amazon Linux) or `vercel/sandbox/node:26` (Ubuntu).
  - `python3.13`: `vercel/sandbox/python:al-3.13.1` (Amazon Linux) or `vercel/sandbox/python:3.14` (Ubuntu, upgrades Python to 3.14).

  On the CLI, replace `--runtime <runtime>` with `--image <image>` using the same mapping. `sandbox ls` now shows an `IMAGE` column instead of `IMAGE/RUNTIME`, and `sandbox sessions list` no longer shows a `RUNTIME` column.

  The `al-` tags support `linux/amd64` only. They run as `vercel-sandbox` and use `dnf` for system packages. Ubuntu images run as `ubuntu` and use `apt-get`. See the [images documentation](https://vercel.com/docs/sandbox/concepts/images) for the full catalog and custom images.

### Minor Changes

- Add an optional `getAuthHeaders` option to authenticate API requests with custom headers instead of `Authorization: Bearer <token>`, such as a DPoP proof (RFC 9449). It's called for every request, retries included, with the request's method and URL, and an optional `onResponse` receives each response's headers. A request rejected with `use_dpop_nonce` is sent once more with new headers. `createApp` in `sandbox` accepts it too and uses it when no `--token` or `VERCEL_AUTH_TOKEN` is given. `withAuthHeaders` is exported to apply a provider to a `fetch` function. ([#405](https://github.com/vercel/sandbox/pull/405))

### Patch Changes

- Updated dependencies [[`167463512cf80b578e15d2249ec0c8aabb8242de`](https://github.com/vercel/sandbox/commit/167463512cf80b578e15d2249ec0c8aabb8242de), [`0ae2eb6fc7eb7ccf703243f64f3bcadb87d9cf9f`](https://github.com/vercel/sandbox/commit/0ae2eb6fc7eb7ccf703243f64f3bcadb87d9cf9f), [`77bb22eb1df4397c7a128081f610f3f6bedc2aa7`](https://github.com/vercel/sandbox/commit/77bb22eb1df4397c7a128081f610f3f6bedc2aa7), [`72d0910f9481dc70c3831fc4fe73c8e5f329b3b2`](https://github.com/vercel/sandbox/commit/72d0910f9481dc70c3831fc4fe73c8e5f329b3b2)]:
  - @vercel/sandbox@5.0.0

## 4.13.0

### Minor Changes

- Deprecate `sandbox drives` in favor of `vercel drives` ([#497](https://github.com/vercel/sandbox/pull/497))

### Patch Changes

- Updated dependencies [[`52fcb6b3436ca3adf932eb1c515d62913c112978`](https://github.com/vercel/sandbox/commit/52fcb6b3436ca3adf932eb1c515d62913c112978)]:
  - @vercel/sandbox@4.1.0

## 4.12.0

### Minor Changes

- Add detached command execution and CLI commands to inspect logs, wait for completion, and stop a running command. ([#391](https://github.com/vercel/sandbox/pull/391))

- Add `sandbox read <name> <path>` (alias `cat`) and `sandbox write <name> <path>` to read a sandbox file to stdout and write stdin to a sandbox file, and `sandbox copy --recursive` to copy whole directories in either direction. Failed copies now exit with a non-zero code. ([#380](https://github.com/vercel/sandbox/pull/380))

- Add `sandbox exec --stdin` to pipe local input into a foreground command. Also add detached stdin writes, selected command output, domain lookup, and Linux users and groups. ([#392](https://github.com/vercel/sandbox/pull/392))

- Add `sandbox create fx` to open fx in the universal image with its default permissions. Print commands to continue the conversation with `fx -c` or stop the sandbox after exiting. ([#413](https://github.com/vercel/sandbox/pull/413))

- Add `credentials: { npm: true }` to `Sandbox.create` and `--credentials=npm` to `create`, `run`, and `sh`, so a sandbox can install your team's private npm packages with Vercel managed credentials injected into the sandbox network policy. `--credentials` takes a comma-separated list, so later credential types share the same flag. ([#453](https://github.com/vercel/sandbox/pull/453))

- Add `--network-policy-file <FILE>` (use `-` for stdin) to `create`, `run`, `sh`, `fork`, and `config network-policy`. It takes the whole network policy as JSON in the SDK's `NetworkPolicy` shape, so the CLI can express any rule the SDK can, such as a request header limited to `GET` and `HEAD`. The SDK exports `parseNetworkPolicy`, which validates untrusted input with the same rules as `Sandbox.create`, rejects unknown keys, and never includes values in its errors. `@vercel/sandbox-mock` re-exports both. ([#417](https://github.com/vercel/sandbox/pull/417))

### Patch Changes

- Use the login shell of the user for interactive sessions when `SHELL` is not set. Before, images without `SHELL` started `sh`, and on Debian-based images `sh` has no line editing. ([#438](https://github.com/vercel/sandbox/pull/438))

- Telemetry now records real team and project ids when `--scope` or `--project` is given as a slug, keeps the slugs out of the id fields, and records the caller's user id. ([#441](https://github.com/vercel/sandbox/pull/441))

- Update `zod` to v4.6.7. ([#450](https://github.com/vercel/sandbox/pull/450))

- Updated dependencies [[`32c74ee8f049ded8e3260d9c3015a500a2fb0f95`](https://github.com/vercel/sandbox/commit/32c74ee8f049ded8e3260d9c3015a500a2fb0f95), [`0ab5f9d177f5e5ec107e0373f9ae234bb8ecb23b`](https://github.com/vercel/sandbox/commit/0ab5f9d177f5e5ec107e0373f9ae234bb8ecb23b), [`201070d07f19faa89acb9a82015331a3b38db57a`](https://github.com/vercel/sandbox/commit/201070d07f19faa89acb9a82015331a3b38db57a), [`5ebd5ed396f6f61f1e99cc560db2751d174672f4`](https://github.com/vercel/sandbox/commit/5ebd5ed396f6f61f1e99cc560db2751d174672f4), [`3b6e77aba56553da9677cbefcaaf340f3bb6ebe9`](https://github.com/vercel/sandbox/commit/3b6e77aba56553da9677cbefcaaf340f3bb6ebe9), [`584633045bdeda5ea013e8af8e0be3bb935e1d20`](https://github.com/vercel/sandbox/commit/584633045bdeda5ea013e8af8e0be3bb935e1d20)]:
  - @vercel/sandbox@4.0.0

## 4.11.1

### Patch Changes

- Fix `createApp()` for CLIs that embed the Sandbox CLI, such as `vercel sandbox`. Since 4.10.0, loading a command also started the standalone CLI, which parsed the host's `process.argv`, failed with `Not a valid subcommand name`, and exited the host process with code 1. ([#411](https://github.com/vercel/sandbox/pull/411))

## 4.11.0

### Minor Changes

- Add `--request-header domain:header=value` and `--request-header-from-env domain:header=ENV_VAR` so the CLI can set an outbound request header in a network policy. Use `--request-header-from-env` to keep a secret out of the command line. ([#410](https://github.com/vercel/sandbox/pull/410))

### Patch Changes

- Update README intro to reflect persistent-by-default sandboxes. ([#408](https://github.com/vercel/sandbox/pull/408))

- Updated dependencies [[`0fd6b326b429167f662b91fd423cdb76a1c0ca76`](https://github.com/vercel/sandbox/commit/0fd6b326b429167f662b91fd423cdb76a1c0ca76)]:
  - @vercel/sandbox@3.9.1

## 4.10.0

### Minor Changes

- Lazy-load commands for faster executions. ([#393](https://github.com/vercel/sandbox/pull/393))

### Patch Changes

- Updated dependencies [[`4495bafcf5269ab00abc8a8c855b5f86e2a57d12`](https://github.com/vercel/sandbox/commit/4495bafcf5269ab00abc8a8c855b5f86e2a57d12), [`4a08262beacd1a30c31edbe3dac85a235716c078`](https://github.com/vercel/sandbox/commit/4a08262beacd1a30c31edbe3dac85a235716c078)]:
  - @vercel/sandbox@3.9.0

## 4.9.0

### Minor Changes

- Add `sandbox extend` to increase a running session's timeout without changing future session defaults, and clarify `sandbox config timeout` help. ([#389](https://github.com/vercel/sandbox/pull/389))

- `sandbox drives get-or-create --max-size` now accepts sizes with units (`200GiB`, `2TiB`) as well as raw bytes, and rejects input it cannot parse instead of truncating it, so `2TiB` is no longer read as 2 bytes. When `--max-size` is omitted, the printed size says where it came from: `max size: 1 TiB (set with --max-size at creation, fixed afterwards)`. ([#342](https://github.com/vercel/sandbox/pull/342))

## 4.8.1

### Patch Changes

- Updated dependencies [[`20bcce60794e30341aefe4ab60a308fdae93a557`](https://github.com/vercel/sandbox/commit/20bcce60794e30341aefe4ab60a308fdae93a557)]:
  - @vercel/sandbox@3.8.0

## 4.8.0

### Minor Changes

- Add `sandbox create claude` to open Claude Code in a new Vercel Sandbox. ([#371](https://github.com/vercel/sandbox/pull/371))

- Add `sandbox create codex` to open Codex in a new Vercel Sandbox. ([#373](https://github.com/vercel/sandbox/pull/373))

- Add `sandbox create opencode` to create a sandbox with the universal image and open OpenCode directly in the terminal. ([#370](https://github.com/vercel/sandbox/pull/370))

- Add `sandbox create pi` to open Pi in a Sandbox with scoped reconnect and stop commands. ([#372](https://github.com/vercel/sandbox/pull/372))

### Patch Changes

- Show a coding agent launch example first in the top-level CLI help. ([#378](https://github.com/vercel/sandbox/pull/378))

- Update `@vercel/oidc` to v4. ([#375](https://github.com/vercel/sandbox/pull/375))

- Updated dependencies [[`515f60b261fd7fa2ae9e5ae58fb8d950e4378089`](https://github.com/vercel/sandbox/commit/515f60b261fd7fa2ae9e5ae58fb8d950e4378089), [`31244aa3280dc3fdca0680933f85971570d73d2d`](https://github.com/vercel/sandbox/commit/31244aa3280dc3fdca0680933f85971570d73d2d)]:
  - @vercel/sandbox@3.7.0

## 4.7.1

### Patch Changes

- Updated dependencies [[`dd2ba29a2c54c8c12573fcb291ed874a6583a7cb`](https://github.com/vercel/sandbox/commit/dd2ba29a2c54c8c12573fcb291ed874a6583a7cb), [`dd2ba29a2c54c8c12573fcb291ed874a6583a7cb`](https://github.com/vercel/sandbox/commit/dd2ba29a2c54c8c12573fcb291ed874a6583a7cb)]:
  - @vercel/sandbox@3.6.1

## 4.7.0

### Minor Changes

- Add a new `sandbox drives fork <parent> <new-name>` subcommand to allow forking a drive into a new one, inheriting the parent drive's data, max size and region. ([#369](https://github.com/vercel/sandbox/pull/369))

### Patch Changes

- Updated dependencies [[`26a1162ec144138382d173416c635a270b692983`](https://github.com/vercel/sandbox/commit/26a1162ec144138382d173416c635a270b692983), [`bc2f85f6803a7562c4c4902e35833a8bb45dd071`](https://github.com/vercel/sandbox/commit/bc2f85f6803a7562c4c4902e35833a8bb45dd071)]:
  - @vercel/sandbox@3.6.0

## 4.6.1

### Patch Changes

- Use the sandbox's SHELL for interactive sessions, falling back to sh when it is unset or empty. ([#353](https://github.com/vercel/sandbox/pull/353))

## 4.6.0

### Minor Changes

- Add sandbox config network to attach or detach a sandbox from Secure Compute, keeping sandbox config network-id available. Explain the Enterprise plan requirement in root help, network configuration help, and network examples. ([#351](https://github.com/vercel/sandbox/pull/351))

### Patch Changes

- Clarify the Enterprise requirement and network ID location in Secure Compute CLI help, and add a creation example. ([#351](https://github.com/vercel/sandbox/pull/351))

- Updated dependencies [[`d5b845bbe1b21fffa79f77bf0cdccb183605703c`](https://github.com/vercel/sandbox/commit/d5b845bbe1b21fffa79f77bf0cdccb183605703c)]:
  - @vercel/sandbox@3.5.1

## 4.5.0

### Minor Changes

- Add support for attaching sandboxes to Secure Compute networks: ([#329](https://github.com/vercel/sandbox/pull/329))
  - In the CLI, use `sandbox create --network-id ID` with your Secure Compute network id
  - In the SDK, use `Sandbox.create({ networkId: 'ID' })` with your Secure Compute network id

### Patch Changes

- Updated dependencies [[`752436bc32174bb6a37068536b231cf7b2c1cded`](https://github.com/vercel/sandbox/commit/752436bc32174bb6a37068536b231cf7b2c1cded)]:
  - @vercel/sandbox@3.5.0

## 4.4.1

### Patch Changes

- Label sizes with binary units (KiB, MiB, GiB, TiB) instead of KB/MB/GB/TB. The CLI already divided by 1024, so a 1 TiB drive printed as `1 TB`; drive, snapshot and network-transfer sizes now match the units used in the docs. ([#341](https://github.com/vercel/sandbox/pull/341))

- `sandbox fork` now looks up the source before forking and warns on stderr when it is running. A fork starts from the source's latest snapshot (or a fresh copy of its runtime when it has none), never from the live filesystem, so anything written in a running source since its last snapshot is left behind while the command still exits 0. The warning points at `sandbox snapshot --stop <source>` as the way to fork the current state, and `fork --help` now says the same. ([#340](https://github.com/vercel/sandbox/pull/340))

- Tag API requests with the AI agent driving the process, when one is ([#320](https://github.com/vercel/sandbox/pull/320))
  detected via `detect-agent`, as an `agent/<name>` phrase in the user-agent
  header. No agent detected means no change to the header. The SDK sends no
  telemetry events; this is request metadata only.
- Updated dependencies [[`fdd6912470338b15e303eaf515a78c21b2b19473`](https://github.com/vercel/sandbox/commit/fdd6912470338b15e303eaf515a78c21b2b19473), [`27ad49a0ccc7aa81a96a3b3c2eaf7948140ce708`](https://github.com/vercel/sandbox/commit/27ad49a0ccc7aa81a96a3b3c2eaf7948140ce708), [`4e7ab569a7e6cd905d43a198f2e08a627457a8ea`](https://github.com/vercel/sandbox/commit/4e7ab569a7e6cd905d43a198f2e08a627457a8ea), [`9d0403de39a4e58a2d37bdc1a00ca810e109e57b`](https://github.com/vercel/sandbox/commit/9d0403de39a4e58a2d37bdc1a00ca810e109e57b)]:
  - @vercel/sandbox@3.4.0

## 4.4.0

### Minor Changes

- Add support for [Drives](https://vercel.com/docs/sandbox/concepts/drives), persistent storage that can store TBs of data and be mounted on sandboxes at a specific path. Drives support point-in-time, read-only snapshots. ([#285](https://github.com/vercel/sandbox/pull/285))

  Get started by creating a drive, then mount it on a sandbox:

  ```sh
  sandbox drives get-or-create workspace-cache

  sandbox create --name my-sandbox --mount workspace-cache:/data
  ```

  Create a snapshot to mount the same drive on multiple sandboxes at a time:

  ```sh
  sandbox drives get-or-create shared

  sandbox create --name reader-1 --mount shared:/data:snapshot
  sandbox create --name reader-2 --mount shared:/data:snapshot
  ```

  Read the documentation to learn more: https://vercel.com/docs/sandbox/concepts/drives

- Add opt-out usage telemetry and AI-agent attribution. The CLI now reports ([#319](https://github.com/vercel/sandbox/pull/319))
  anonymous usage events (subcommand, CLI version, platform, and the AI agent
  driving the invocation, detected via `detect-agent`) to Vercel's telemetry
  bridge, and tags API requests with the detected agent in the user-agent
  header. Manage collection with `sandbox telemetry status|enable|disable`,
  `VERCEL_SANDBOX_TELEMETRY_DISABLED=1`, or inspect events without sending via
  `VERCEL_TELEMETRY_DEBUG=1`. Running as `vercel sandbox` respects the Vercel
  CLI's own telemetry preference.

### Patch Changes

- Updated dependencies [[`6afca1fe55c9058416b622d1108123134bc5ff5e`](https://github.com/vercel/sandbox/commit/6afca1fe55c9058416b622d1108123134bc5ff5e)]:
  - @vercel/sandbox@3.3.0

## 4.3.0

### Minor Changes

- Add `sandbox sh --rm` to create a non-persistent sandbox and remove it when the shell exits. ([#324](https://github.com/vercel/sandbox/pull/324))

### Patch Changes

- Update region hints to cover all 19 Vercel regions. ([#326](https://github.com/vercel/sandbox/pull/326))

- Updated dependencies [[`fa937652e5b9fabf0735a7fc2dceade7f68bbd57`](https://github.com/vercel/sandbox/commit/fa937652e5b9fabf0735a7fc2dceade7f68bbd57)]:
  - @vercel/sandbox@3.2.2

## 4.2.1

### Patch Changes

- Ensure that the interactive server is available before creating websocket connection requests. ([#317](https://github.com/vercel/sandbox/pull/317))

- Updated dependencies [[`bb190077ca365bab432c98a2f5bb6e8e2621cf10`](https://github.com/vercel/sandbox/commit/bb190077ca365bab432c98a2f5bb6e8e2621cf10)]:
  - @vercel/sandbox@3.2.1

## 4.2.0

### Minor Changes

- Add a `deleteOrphanSnapshots` option when deleting a sandbox. ([#316](https://github.com/vercel/sandbox/pull/316))

  Deleting a persistent sandbox left all of its snapshots alive until they expired. `sandbox.delete({ deleteOrphanSnapshots: true })` in the SDK and `sandbox remove <name> --delete-orphan-snapshots` in the CLI now also delete the snapshots of that sandbox that no other sandbox uses. It defaults to `false`, so the existing behaviour is unchanged.

### Patch Changes

- Updated dependencies [[`6a9d34f0a2a469fda4818ae81e21c80418d095cd`](https://github.com/vercel/sandbox/commit/6a9d34f0a2a469fda4818ae81e21c80418d095cd)]:
  - @vercel/sandbox@3.2.0

## 4.1.0

### Minor Changes

- Add multi-region support: ([#301](https://github.com/vercel/sandbox/pull/301))

  - New `region` and `failoverRegions` options on sandbox create, fork, and update (SDK), with matching flags on `sandbox create`, `fork`, `run`, `sh`, and the `sandbox config region` / `sandbox config failover-regions` commands (CLI).
  - New `failoverRegions` getter on `Sandbox` and `regions` getter on `Snapshot`.
  - Regions are now shown in `sandbox ls`, `sessions list`, `snapshots list`/`get`, `sandbox config list`, and the create/fork summary.

### Patch Changes

- Accept `none` for `--failover-regions` on `sandbox create`, `sandbox run` and `sandbox fork`. ([#310](https://github.com/vercel/sandbox/pull/310))

  `sandbox config failover-regions <name> none` already clears the list, but at creation time
  `none` was forwarded as a literal region name and rejected by the API. With a project-level
  default failover list there was no way to create a sandbox in one of those regions from the
  CLI, while the SDK and the HTTP API both accept an empty `failoverRegions` array.

  The `none` sentinel is now shared between `create`/`run`/`fork` and `config`.

- `Sandbox.region` and `Sandbox.failoverRegions` no longer return `undefined`: the getters now report the platform defaults (`iad1` and `[]`) when the API omits the fields, so their types are `string` and `string[]`. The new `DEFAULT_SANDBOX_REGION` export makes the default region readable. ([#301](https://github.com/vercel/sandbox/pull/301))

- Updated dependencies [[`2997ecc32a77c145289fbbd89ae2dc0214767ae3`](https://github.com/vercel/sandbox/commit/2997ecc32a77c145289fbbd89ae2dc0214767ae3), [`2997ecc32a77c145289fbbd89ae2dc0214767ae3`](https://github.com/vercel/sandbox/commit/2997ecc32a77c145289fbbd89ae2dc0214767ae3), [`2023195eafe3199c2372f7dad8bfaf0878267c52`](https://github.com/vercel/sandbox/commit/2023195eafe3199c2372f7dad8bfaf0878267c52)]:
  - @vercel/sandbox@3.1.0

## 4.0.1

### Patch Changes

- Sandbox-lookup 404 errors are now quiet and actionable: the error states the name was not found, the status code, and a closing hint to run `sandbox ls --all`. The request URL and response-buffer path move behind `DEBUG=sandbox:errors`. ([#298](https://github.com/vercel/sandbox/pull/298))

- `create` and `fork` output now ends with a connect hint (`connect with: sandbox ssh <name>`), so a fresh sandbox never leaves you without a next step. Composing commands like `run` suppress it. ([#296](https://github.com/vercel/sandbox/pull/296))

- `sandbox sh <command>` now explains that `sh` takes no command and points at `sandbox run -i <command>`. ([#299](https://github.com/vercel/sandbox/pull/299))

- `create`, `sh`, and `run` check for a newer published CLI and print an update notice when the install is behind. The result is cached to a file and refreshed at most once per hour; when a lookup does run it happens concurrently with sandbox creation and is aborted as the command finishes, so it never adds latency or delays exit. Disable with `SANDBOX_SKIP_VERSION_CHECK=1`. ([#297](https://github.com/vercel/sandbox/pull/297))

- Updated dependencies [[`0d3b1aa410454b20562ea010cd66611a9a477b2d`](https://github.com/vercel/sandbox/commit/0d3b1aa410454b20562ea010cd66611a9a477b2d), [`bd4110aa6231a2e845630cc02e9d69cb02fb28ad`](https://github.com/vercel/sandbox/commit/bd4110aa6231a2e845630cc02e9d69cb02fb28ad), [`2c2c942239fd9ef47bed0b9295389b702ce6c0ff`](https://github.com/vercel/sandbox/commit/2c2c942239fd9ef47bed0b9295389b702ce6c0ff)]:
  - @vercel/sandbox@3.0.1

## 4.0.0

### Major Changes

- Add support for Vercel Managed Images and deprecate the `runtime` option in the SDK and CLI. Runtime-based creation remains supported through the legacy v2 API; image-based and default creation use the v3 API. Passing both `runtime` and `image` is an error. ([#276](https://github.com/vercel/sandbox/pull/276))

  Sandboxes that do not specify an image now use `vercel/sandbox/universal`. The previous default was the `node24` runtime on Amazon Linux 2023. The new default is based on Ubuntu and includes Node.js 24, Bun, Python 3.14, coding agents, and common development and debugging tools.

  Existing `runtime` calls continue to work, it's recommended to migrate to Vercel managed images when possible:

  - Not using `runtime`: omit `image` to use the new Universal image, or set `image: "vercel/sandbox/node:24"` for an Ubuntu-based Node.js equivalent to the previous default.
  - Using `runtime: "node22"`: use `image: "vercel/sandbox/node:22"` for an Ubuntu-based equivalent.
  - Using `runtime: "node24"`: use `image: "vercel/sandbox/node:24"` for an Ubuntu-based equivalent.
  - Using `runtime: "node26"`: use `image: "vercel/sandbox/node:26"` for an Ubuntu-based equivalent.
  - Using `runtime: "python3.13"`: use `image: "vercel/sandbox/python:3.14"` for an Ubuntu-based equivalent, and note the Python version upgrade.

### Patch Changes

- Use the invoked app name in help examples so `vercel sandbox --help` shows `vercel sandbox ...` commands instead of the standalone `sandbox ...` form, which is not on PATH for Vercel CLI users. ([#269](https://github.com/vercel/sandbox/pull/269))

- Updated dependencies [[`5c9e2d5f34f20632ed5a1de1288e811b67b95423`](https://github.com/vercel/sandbox/commit/5c9e2d5f34f20632ed5a1de1288e811b67b95423)]:
  - @vercel/sandbox@3.0.0

## 3.5.5

### Patch Changes

- Updated dependencies [[`2bd5c12d0681ef93c530c97d35564d3d625fd0f3`](https://github.com/vercel/sandbox/commit/2bd5c12d0681ef93c530c97d35564d3d625fd0f3)]:
  - @vercel/sandbox@2.9.2

## 3.5.4

### Patch Changes

- Updated dependencies [[`fa487a36f7fa9e33b49ad57e996252b02270afc6`](https://github.com/vercel/sandbox/commit/fa487a36f7fa9e33b49ad57e996252b02270afc6)]:
  - @vercel/sandbox@2.9.1

## 3.5.3

### Patch Changes

- Updated dependencies [[`80974e511e4ba755c70851bc5c8a5c0e9b8e7177`](https://github.com/vercel/sandbox/commit/80974e511e4ba755c70851bc5c8a5c0e9b8e7177)]:
  - @vercel/sandbox@2.9.0

## 3.5.2

### Patch Changes

- Updated dependencies [[`96aa20fa031fff84c732c045ab68976034ae3d35`](https://github.com/vercel/sandbox/commit/96aa20fa031fff84c732c045ab68976034ae3d35)]:
  - @vercel/sandbox@2.8.0

## 3.5.1

### Patch Changes

- Updated dependencies [[`79a9c8ae183131e6f80719c719957b3d6f4a15d9`](https://github.com/vercel/sandbox/commit/79a9c8ae183131e6f80719c719957b3d6f4a15d9)]:
  - @vercel/sandbox@2.7.1

## 3.5.0

### Minor Changes

- Show the source image in `sandbox ls` by renaming the `RUNTIME` column to `RUNTIME/IMAGE`, which falls back to the image reference for image-based sandboxes ([#253](https://github.com/vercel/sandbox/pull/253))

### Patch Changes

- Updated dependencies [[`a2237010b52cf908c15405b5359174d7ab56b12a`](https://github.com/vercel/sandbox/commit/a2237010b52cf908c15405b5359174d7ab56b12a), [`9cb06e6a1f4aeb9a9ef72da67d7c757ab49e5d37`](https://github.com/vercel/sandbox/commit/9cb06e6a1f4aeb9a9ef72da67d7c757ab49e5d37)]:
  - @vercel/sandbox@2.7.0

## 3.4.3

### Patch Changes

- Retry transient authorization failures after refreshing a stored access token. ([#247](https://github.com/vercel/sandbox/pull/247))

- Updated dependencies [[`871e8b71f9a33beb804524f46f176cfc861716c3`](https://github.com/vercel/sandbox/commit/871e8b71f9a33beb804524f46f176cfc861716c3)]:
  - @vercel/sandbox@2.6.1

## 3.4.2

### Patch Changes

- Updated dependencies [[`c8678da4135df0b9e72f77e1ee9885cc2c30ab65`](https://github.com/vercel/sandbox/commit/c8678da4135df0b9e72f77e1ee9885cc2c30ab65)]:
  - @vercel/sandbox@2.6.0

## 3.4.1

### Patch Changes

- Un-deprecate `sandbox sh` as a quick way to run a sandbox and SSH into it directly ([#241](https://github.com/vercel/sandbox/pull/241))

- Updated dependencies [[`68d7fd6b124f27862ba5f7a0788d87be606eb9a3`](https://github.com/vercel/sandbox/commit/68d7fd6b124f27862ba5f7a0788d87be606eb9a3)]:
  - @vercel/sandbox@2.5.0

## 3.4.0

### Minor Changes

- Report the live timeout deadline of running sandboxes. `Sandbox.list` and `Sandbox.get` now expose `expiresAt`, reflecting the current session's deadline including any timeout extensions, and `sandbox list` renders it in the `TIMEOUT` column. `Sandbox.update({ timeout })` (and `sandbox config timeout`) now also extends the currently running session so an increased timeout takes effect immediately instead of only applying to future sessions. ([#239](https://github.com/vercel/sandbox/pull/239))

### Patch Changes

- Updated dependencies [[`144b3d9a6142de990326a932f3b7fcdb5593210c`](https://github.com/vercel/sandbox/commit/144b3d9a6142de990326a932f3b7fcdb5593210c)]:
  - @vercel/sandbox@2.4.0

## 3.3.1

### Patch Changes

- Fix the interactive shell prompt so that it is built from POSIX-portable primitives — it renders correctly regardless of which POSIX compatible shell (`bash`, `dash`, busybox `ash`) a custom image ships as `/bin/sh`. ([#236](https://github.com/vercel/sandbox/pull/236))

## 3.3.0

### Minor Changes

- Support creating a sandbox from a custom image via the new `image` option on `Sandbox.create` and the `--image` flag on `sandbox create` / `sandbox run`. ([#232](https://github.com/vercel/sandbox/pull/232))

### Patch Changes

- Updated dependencies [[`4e1c5d868e66b9069a294ded3b2e20e08e0db10b`](https://github.com/vercel/sandbox/commit/4e1c5d868e66b9069a294ded3b2e20e08e0db10b), [`387675a3b46819e46362c359aed4b397065a180f`](https://github.com/vercel/sandbox/commit/387675a3b46819e46362c359aed4b397065a180f)]:
  - @vercel/sandbox@2.3.0

## 3.2.2

### Patch Changes

- Bump `ws` from `^8.18.3` to `^8.21.0` to address CVE-2026-48779, a high-severity memory exhaustion DoS triggered by a high volume of tiny fragments and data chunks. ([#228](https://github.com/vercel/sandbox/pull/228))

## 3.2.1

### Patch Changes

- Fix scope inference failing with a raw Zod validation error. Teams missing `updatedAt` are now kept and malformed team entries are skipped. The CLI also no longer leaks raw validation details when scope can't be determined, showing a friendly hint instead. OAuth response parse failures are masked the same way. ([#225](https://github.com/vercel/sandbox/pull/225))

- Prettify timeout and API errors. Unknown errors print a single line; set `DEBUG=sandbox:errors` to see the full stack. ([#226](https://github.com/vercel/sandbox/pull/226))

- Updated dependencies [[`d57891c7552f872a0ce659b4b55aaa8d85415a2f`](https://github.com/vercel/sandbox/commit/d57891c7552f872a0ce659b4b55aaa8d85415a2f)]:
  - @vercel/sandbox@2.2.1

## 3.2.0

### Minor Changes

- Move the interactive shell server out of the sandbox and into the sandbox-controller. `sandbox connect`/`ssh` (CLI) and the new `Sandbox.openInteractive()` (SDK) now request a WebSocket URL and token from the API and connect to the controller-hosted PTY, instead of installing and bootstrapping the `vc-interactive-server` binary inside the sandbox at connect time. This removes the bundled server binary along with the `@vercel/pty-tunnel` and `@vercel/pty-tunnel-server` packages. ([#222](https://github.com/vercel/sandbox/pull/222))

### Patch Changes

- Updated dependencies [[`4b8970d53239f50384063ddd8690ff0091f5eaa0`](https://github.com/vercel/sandbox/commit/4b8970d53239f50384063ddd8690ff0091f5eaa0), [`b37dcabfa323a1a8a13c5479dce8c28dcdbce7f4`](https://github.com/vercel/sandbox/commit/b37dcabfa323a1a8a13c5479dce8c28dcdbce7f4)]:
  - @vercel/sandbox@2.2.0

## 3.1.2

### Patch Changes

- Update Undici version to fix incompatibility with Node.js 26 ([#220](https://github.com/vercel/sandbox/pull/220))

- Updated dependencies [[`3ba842a5d029177b11a619f3ae6c5b4b0dd8b215`](https://github.com/vercel/sandbox/commit/3ba842a5d029177b11a619f3ae6c5b4b0dd8b215)]:
  - @vercel/sandbox@2.1.1

## 3.1.1

### Patch Changes

- Fix `sandbox connect` hanging or failing on a stopped/resumed sandbox. The interactive shell now surfaces `attach()` failures instead of swallowing them once the connection handshake lands, always stops the spinner on teardown (so a failure can no longer hang the process), and includes the in-sandbox server's stderr when the interactive server exits early. The in-sandbox `vc-interactive-server` also health-checks a reused server before trusting a leftover config file, so a stale `/tmp/vercel/interactive/config.json` restored from a snapshot no longer causes it to connect to a dead socket. ([#215](https://github.com/vercel/sandbox/pull/215))

## 3.1.0

### Minor Changes

- Add `timeoutMs` to `runCommand` (SDK) and a `--timeout <duration>` flag to `sandbox exec` (CLI). ([#212](https://github.com/vercel/sandbox/pull/212))

### Patch Changes

- Updated dependencies [[`e557536b5499c6f538f45c87c2592afcfd897f8f`](https://github.com/vercel/sandbox/commit/e557536b5499c6f538f45c87c2592afcfd897f8f)]:
  - @vercel/sandbox@2.1.0

## 3.0.2

### Patch Changes

- Retry the interactive shell WebSocket open on connection failure so `sandbox connect` recovers when the sandbox-router cache is briefly stale after a named-sandbox resume. ([#210](https://github.com/vercel/sandbox/pull/210))

- Show the current snapshot's siblings in `snapshots tree`. The tree now reads the API's `anchor` node so snapshots sharing the current snapshot's parent are listed, and siblings are rendered by snapshot ID instead of source session ID. ([#211](https://github.com/vercel/sandbox/pull/211))

- Updated dependencies [[`7a0cddea2848ad040a5281d6fd817cbc421ffc0e`](https://github.com/vercel/sandbox/commit/7a0cddea2848ad040a5281d6fd817cbc421ffc0e)]:
  - @vercel/sandbox@2.0.2

## 3.0.1

### Patch Changes

- Updated dependencies [[`b09b96042e017ac5ffe1d087ba583105167ac58c`](https://github.com/vercel/sandbox/commit/b09b96042e017ac5ffe1d087ba583105167ac58c)]:
  - @vercel/sandbox@2.0.1

## 3.0.0

### Major Changes

- Introduce long-lived sandboxes to the CLI ([#177](https://github.com/vercel/sandbox/pull/177))

### Minor Changes

- Support pagination (CLI and SDK) when listing sandboxes, snapshots, sessions ([#177](https://github.com/vercel/sandbox/pull/177))

- Add `sandbox config ports` subcommand to update the sandbox's ports. ([#203](https://github.com/vercel/sandbox/pull/203))

- Rename sandbox to session, namedSandbox to sandbox ([#177](https://github.com/vercel/sandbox/pull/177))

- Support keepLastSnapshots feature for CLI and SDK ([#193](https://github.com/vercel/sandbox/pull/193))

- Support default snapshot expiration for persistent sandboxes ([#177](https://github.com/vercel/sandbox/pull/177))

- Refactor the sandbox update and deprecate old network-policy update ([#177](https://github.com/vercel/sandbox/pull/177))

- Automatically scale memory to vcpu when updating ([#177](https://github.com/vercel/sandbox/pull/177))

- Move to cursor pagination. Support new sortyBy parameter for lists. Support new statusUpdatedAt filter ([#177](https://github.com/vercel/sandbox/pull/177))

- Add `Sandbox.fork(...)` to the SDK and `sandbox fork <source>` to the CLI for forking an existing sandbox into a new one. ([#205](https://github.com/vercel/sandbox/pull/205))

- Remove support for blocking parameter in .stop() and default to always blocking. Improve CLI output when stopping a sandbox. ([#177](https://github.com/vercel/sandbox/pull/177))

- Lists now unwrap the json and return the items and pagination fields directly ([#177](https://github.com/vercel/sandbox/pull/177))

- Support snapshot tree pagination ([#191](https://github.com/vercel/sandbox/pull/191))

- support new --name option for snapshots list, support new --stop option for run ([#177](https://github.com/vercel/sandbox/pull/177))

### Patch Changes

- Default to `--sort-by=name` when using `--name-prefix` in `sandbox ls` ([#177](https://github.com/vercel/sandbox/pull/177))

- Fix resume race-condition ([#177](https://github.com/vercel/sandbox/pull/177))

- Add support for patch + delete v2 endpoints for named sandboxes. ([#177](https://github.com/vercel/sandbox/pull/177))

- Add support for tags ([#177](https://github.com/vercel/sandbox/pull/177))

- Fix transient 401 on the first sandbox command after auto-login by retrying the command when the token was just obtained, to absorb cross-region auth token replication lag. ([#192](https://github.com/vercel/sandbox/pull/192))

- Add Node 26 support. ([#177](https://github.com/vercel/sandbox/pull/177))

- Fix bug where the first ssh connection hang ([#177](https://github.com/vercel/sandbox/pull/177))

- Improve timeout hour format and example values ([#177](https://github.com/vercel/sandbox/pull/177))

- Support updading current-snapshot-id of an existing sandbox ([#177](https://github.com/vercel/sandbox/pull/177))

- Add support for updating tags and displaying tags in config. ([#177](https://github.com/vercel/sandbox/pull/177))

- Fix JsDocs, messages and double-error message bug ([#177](https://github.com/vercel/sandbox/pull/177))

- Updated dependencies [[`87ddf050b0e196278becaf3550ee2857afa63c5d`](https://github.com/vercel/sandbox/commit/87ddf050b0e196278becaf3550ee2857afa63c5d), [`4a0ff5fb141597ff536b0ff900d595b92e8a6a6e`](https://github.com/vercel/sandbox/commit/4a0ff5fb141597ff536b0ff900d595b92e8a6a6e), [`f3b01827c3af58aecdcf70ce5247346cbd706654`](https://github.com/vercel/sandbox/commit/f3b01827c3af58aecdcf70ce5247346cbd706654), [`d9f6e1ca6f376a53ec9d0a81cc90a1323daa758b`](https://github.com/vercel/sandbox/commit/d9f6e1ca6f376a53ec9d0a81cc90a1323daa758b), [`88cfb449d6bef767bca1967ec371fdb8b9d7d48d`](https://github.com/vercel/sandbox/commit/88cfb449d6bef767bca1967ec371fdb8b9d7d48d), [`2ddaa6f794a409a140a2918910ccdaa1148ae4bc`](https://github.com/vercel/sandbox/commit/2ddaa6f794a409a140a2918910ccdaa1148ae4bc), [`087d659d40f06adac8e7b66f287c6424ec70539d`](https://github.com/vercel/sandbox/commit/087d659d40f06adac8e7b66f287c6424ec70539d), [`d06dbdc459917d8ab8ebde151a113c5124a2a49c`](https://github.com/vercel/sandbox/commit/d06dbdc459917d8ab8ebde151a113c5124a2a49c), [`c6bd09c3f5bad4305ce64e5f1ef38746af0d0f7e`](https://github.com/vercel/sandbox/commit/c6bd09c3f5bad4305ce64e5f1ef38746af0d0f7e), [`b4d5514d4715a2613d22b13dd81d420c873cb160`](https://github.com/vercel/sandbox/commit/b4d5514d4715a2613d22b13dd81d420c873cb160), [`ecfb31fddea2368ba20ec30de5ef836819f6b706`](https://github.com/vercel/sandbox/commit/ecfb31fddea2368ba20ec30de5ef836819f6b706), [`39bc7be123fdd9393577d4adf663cfc1b5282399`](https://github.com/vercel/sandbox/commit/39bc7be123fdd9393577d4adf663cfc1b5282399), [`562978ea03265bc4e2318ff733e037ee61b8e446`](https://github.com/vercel/sandbox/commit/562978ea03265bc4e2318ff733e037ee61b8e446), [`e9b2276693c47e6e2e0f91200be9650d5dfbc7f8`](https://github.com/vercel/sandbox/commit/e9b2276693c47e6e2e0f91200be9650d5dfbc7f8), [`8e4e138a78f38df4c15fa9bcc8c902fda9d5e662`](https://github.com/vercel/sandbox/commit/8e4e138a78f38df4c15fa9bcc8c902fda9d5e662), [`2bef94691e38c4f74e28b73f5459d4496fcbd798`](https://github.com/vercel/sandbox/commit/2bef94691e38c4f74e28b73f5459d4496fcbd798), [`4732c8d52cc64d84194470920c1b5f0fcdc45911`](https://github.com/vercel/sandbox/commit/4732c8d52cc64d84194470920c1b5f0fcdc45911), [`bac116b960cc8b4cca5c90be81e3f1936bb51965`](https://github.com/vercel/sandbox/commit/bac116b960cc8b4cca5c90be81e3f1936bb51965), [`4debd21d0c734393735b0b1b632a400b4aed6bc8`](https://github.com/vercel/sandbox/commit/4debd21d0c734393735b0b1b632a400b4aed6bc8), [`864eb6f502ef8b54ab73c3e3a9f2c484152ca528`](https://github.com/vercel/sandbox/commit/864eb6f502ef8b54ab73c3e3a9f2c484152ca528), [`7d753e83149f99c5c4b97a8f426f5c0f2aa00161`](https://github.com/vercel/sandbox/commit/7d753e83149f99c5c4b97a8f426f5c0f2aa00161), [`473650e619b1062a0969351d7533bde1f60be342`](https://github.com/vercel/sandbox/commit/473650e619b1062a0969351d7533bde1f60be342), [`1db1d95343317e8d4ad8fcbbdf5f2a694dc28259`](https://github.com/vercel/sandbox/commit/1db1d95343317e8d4ad8fcbbdf5f2a694dc28259), [`4e1c6f5849cb65e1e7e1136a9f728fa84bd7d3fa`](https://github.com/vercel/sandbox/commit/4e1c6f5849cb65e1e7e1136a9f728fa84bd7d3fa), [`aab45e2a81147075ecfb8c7ad7749f607f5fc1ce`](https://github.com/vercel/sandbox/commit/aab45e2a81147075ecfb8c7ad7749f607f5fc1ce), [`cae4ba94b7aa2bf1abf89865e72c6fa038477081`](https://github.com/vercel/sandbox/commit/cae4ba94b7aa2bf1abf89865e72c6fa038477081), [`f618e137ede7b4d0605f20897ff27d9cccf0b5c4`](https://github.com/vercel/sandbox/commit/f618e137ede7b4d0605f20897ff27d9cccf0b5c4), [`e3f14b01e161576793a8ae3b276cc9cc84b0d7ea`](https://github.com/vercel/sandbox/commit/e3f14b01e161576793a8ae3b276cc9cc84b0d7ea)]:
  - @vercel/sandbox@2.0.0

## 3.0.0-beta.26

### Minor Changes

- Add `Sandbox.fork(...)` to the SDK and `sandbox fork <source>` to the CLI for forking an existing sandbox into a new one. The fork copies as many config parameters as the server exposes — `resources` (vcpus), `timeout`, `networkPolicy`, `tags`, `ports`, `persistent`, `snapshotExpiration`, `keepLastSnapshots` — and lets the caller override any of them. Environment variables are not copied (encrypted server-side) and must be re-supplied via `env` / `--env`. ([#205](https://github.com/vercel/sandbox/pull/205))

  **Breaking**: removed `sandbox create --sandbox-snapshot <name>` and `Snapshot.fromSandbox(name)`. Use `sandbox fork <name>` / `Sandbox.fork({ sourceSandbox: name })` instead. Raw snapshot IDs are still supported via `sandbox create --snapshot <id>` and `Sandbox.create({ source: { type: "snapshot", snapshotId } })`.

### Patch Changes

- Updated dependencies [[`7d753e83149f99c5c4b97a8f426f5c0f2aa00161`](https://github.com/vercel/sandbox/commit/7d753e83149f99c5c4b97a8f426f5c0f2aa00161)]:
  - @vercel/sandbox@2.0.0-beta.24

## 3.0.0-beta.25

### Minor Changes

- Add `sandbox config ports` subcommand to update the sandbox's ports. ([#203](https://github.com/vercel/sandbox/pull/203))

### Patch Changes

- Updated dependencies [[`864eb6f502ef8b54ab73c3e3a9f2c484152ca528`](https://github.com/vercel/sandbox/commit/864eb6f502ef8b54ab73c3e3a9f2c484152ca528)]:
  - @vercel/sandbox@2.0.0-beta.23

## 3.0.0-beta.24

### Minor Changes

- Support snapshot tree pagination ([#191](https://github.com/vercel/sandbox/pull/191))

### Patch Changes

- Updated dependencies [[`88cfb449d6bef767bca1967ec371fdb8b9d7d48d`](https://github.com/vercel/sandbox/commit/88cfb449d6bef767bca1967ec371fdb8b9d7d48d), [`f618e137ede7b4d0605f20897ff27d9cccf0b5c4`](https://github.com/vercel/sandbox/commit/f618e137ede7b4d0605f20897ff27d9cccf0b5c4)]:
  - @vercel/sandbox@2.0.0-beta.22

## 3.0.0-beta.23

### Minor Changes

- Support keepLastSnapshots feature for CLI and SDK ([#193](https://github.com/vercel/sandbox/pull/193))

### Patch Changes

- Fix transient 401 on the first sandbox command after auto-login by retrying the command when the token was just obtained, to absorb cross-region auth token replication lag. ([#192](https://github.com/vercel/sandbox/pull/192))

- Updated dependencies [[`c6bd09c3f5bad4305ce64e5f1ef38746af0d0f7e`](https://github.com/vercel/sandbox/commit/c6bd09c3f5bad4305ce64e5f1ef38746af0d0f7e)]:
  - @vercel/sandbox@2.0.0-beta.21

## 3.0.0-beta.22

### Minor Changes

- Support new CLI --sandbox-snapshot parameter and new SDK static method Snapshot.fromSandbox(<sandbox-name>) ([#189](https://github.com/vercel/sandbox/pull/189))

### Patch Changes

- Updated dependencies [[`4a0ff5fb141597ff536b0ff900d595b92e8a6a6e`](https://github.com/vercel/sandbox/commit/4a0ff5fb141597ff536b0ff900d595b92e8a6a6e), [`ecfb31fddea2368ba20ec30de5ef836819f6b706`](https://github.com/vercel/sandbox/commit/ecfb31fddea2368ba20ec30de5ef836819f6b706)]:
  - @vercel/sandbox@2.0.0-beta.20

## 3.0.0-beta.21

### Patch Changes

- Add Node 26 support. ([#181](https://github.com/vercel/sandbox/pull/181))

- Updated dependencies [[`b4126273497e08057bec448e965f3f157856254b`](https://github.com/vercel/sandbox/commit/b4126273497e08057bec448e965f3f157856254b)]:
  - @vercel/sandbox@2.0.0-beta.19

## 3.0.0-beta.20

### Patch Changes

- Updated dependencies [[`0c62cab5ab16af355ca57d1a19ab1e6e70899060`](https://github.com/vercel/sandbox/commit/0c62cab5ab16af355ca57d1a19ab1e6e70899060)]:
  - @vercel/sandbox@2.0.0-beta.18

## 3.0.0-beta.19

### Minor Changes

- Support pagination (CLI and SDK) when listing sandboxes, snapshots, sessions

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.17

## 3.0.0-beta.18

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.16

## 3.0.0-beta.17

### Minor Changes

- Remove support for blocking parameter in .stop() and default to always blocking. Improve CLI output when stopping a sandbox.

### Patch Changes

- Improve timeout hour format and example values ([#156](https://github.com/vercel/sandbox/pull/156))

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.15

## 3.0.0-beta.16

### Patch Changes

- Support updading current-snapshot-id of an existing sandbox

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.14

## 3.0.0-beta.15

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.13

## 3.0.0-beta.14

### Minor Changes

- Rebase from main

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.12

## 3.0.0-beta.13

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.11

## 3.0.0-beta.12

### Minor Changes

- Support default snapshot expiration for persistent sandboxes

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.10

## 3.0.0-beta.11

### Patch Changes

- Default to `--sort-by=name` when using `--name-prefix` in `sandbox ls` ([#113](https://github.com/vercel/sandbox/pull/113))

## 3.0.0-beta.10

### Patch Changes

- Add support for updating tags and display tags in config

## 3.0.0-beta.9

### Minor Changes

- Move to cursor pagination. Support new sortyBy parameter for lists. Support new statusUpdatedAt filter

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.9

## 3.0.0-beta.8

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.8

## 3.0.0-beta.7

### Patch Changes

- Fix resume race-condition ([#97](https://github.com/vercel/sandbox/pull/97))

- Fix bug where the first ssh connection hang ([#98](https://github.com/vercel/sandbox/pull/98))

- Fix JsDocs, messages and double-error message bug ([#94](https://github.com/vercel/sandbox/pull/94))

- Updated dependencies [[`d4ac7da0362f06e9095261eb36f802cf2c862b6d`](https://github.com/vercel/sandbox/commit/d4ac7da0362f06e9095261eb36f802cf2c862b6d), [`851f5106054adb4ff61806dded1712bf9c917451`](https://github.com/vercel/sandbox/commit/851f5106054adb4ff61806dded1712bf9c917451)]:
  - @vercel/sandbox@2.0.0-beta.7

## 3.0.0-beta.6

### Minor Changes

- Rename sandbox to session, namedSandbox to sandbox

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.5

## 3.0.0-beta.5

### Patch Changes

- Add support for patch + delete v2 endpoints for named sandboxes.

- Updated dependencies [[`67d41ad2c78913125c25d86acd9ee6a505170ca1`](https://github.com/vercel/sandbox/commit/67d41ad2c78913125c25d86acd9ee6a505170ca1)]:
  - @vercel/sandbox@2.0.0-beta.4

## 3.0.0-beta.4

### Minor Changes

- Support new --stop option for exec/run, support new --name option for snaphosts list

- support new --name option for snapshots list, support new --stop option for run

## 3.0.0-beta.3

### Minor Changes

- Automatically scale memory to vcpu when updating

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.3

## 3.0.0-beta.2

### Minor Changes

- Refactor the sandbox update and deprecate old network-policy update

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.2

## 3.0.0-beta.1

### Major Changes

- Introduce long-lived sandboxes to the CLI

### Patch Changes

- Updated dependencies []:
  - @vercel/sandbox@2.0.0-beta.1

## 3.0.0-beta.0

### Major Changes

- Support named sandboxes

## 2.5.12

### Patch Changes

- Add Node 26 support. ([#179](https://github.com/vercel/sandbox/pull/179))

- Updated dependencies [[`6d905b4ddb4590c0b10a4522e3ed8f76019165fe`](https://github.com/vercel/sandbox/commit/6d905b4ddb4590c0b10a4522e3ed8f76019165fe)]:
  - @vercel/sandbox@1.10.2

## 2.5.11

### Patch Changes

- Improve timeout hour format and example values ([#150](https://github.com/vercel/sandbox/pull/150))

- Updated dependencies [[`92725f07386f692c9492deff6ba4595fa754c465`](https://github.com/vercel/sandbox/commit/92725f07386f692c9492deff6ba4595fa754c465)]:
  - @vercel/sandbox@1.10.1

## 2.5.10

### Patch Changes

- Smarter fallback team selection for scope inference: tries `defaultTeamId` first, then the best hobby-plan OWNER team (personal team or most recently updated). Filters fallback candidates by `billing.plan === 'hobby'` to avoid selecting pro/enterprise teams. Skips teams that return 403 and shows a helpful error when no team allows sandbox creation. ([#120](https://github.com/vercel/sandbox/pull/120))

- Updated dependencies [[`9dc0ac96d1d531b5a44786c92d6ddc2ce4890791`](https://github.com/vercel/sandbox/commit/9dc0ac96d1d531b5a44786c92d6ddc2ce4890791), [`494c2ddae5899b7f793cbd906a2a62260bd08885`](https://github.com/vercel/sandbox/commit/494c2ddae5899b7f793cbd906a2a62260bd08885), [`3fbabb95946771e41d8b17b7f8cb8d2972beba25`](https://github.com/vercel/sandbox/commit/3fbabb95946771e41d8b17b7f8cb8d2972beba25), [`42515e1ede4468fad204e5332ade0ee5d8dce3e5`](https://github.com/vercel/sandbox/commit/42515e1ede4468fad204e5332ade0ee5d8dce3e5)]:
  - @vercel/sandbox@1.10.0

## 2.5.9

### Patch Changes

- Updated dependencies [[`9555162f33690dfa18530aeca93af05188ebd2ed`](https://github.com/vercel/sandbox/commit/9555162f33690dfa18530aeca93af05188ebd2ed)]:
  - @vercel/sandbox@1.9.3

## 2.5.8

### Patch Changes

- Updated dependencies [[`b91b9e49fb7d2c5a4b601c07c125e6e5a2c43441`](https://github.com/vercel/sandbox/commit/b91b9e49fb7d2c5a4b601c07c125e6e5a2c43441)]:
  - @vercel/sandbox@1.9.2

## 2.5.7

### Patch Changes

- Updated dependencies [[`cf13a34221c2b83c25c73d94929d05e0a697aecf`](https://github.com/vercel/sandbox/commit/cf13a34221c2b83c25c73d94929d05e0a697aecf), [`772989c59a3c27efa98153cdc54b6e35c1c15eae`](https://github.com/vercel/sandbox/commit/772989c59a3c27efa98153cdc54b6e35c1c15eae), [`184cd42d8d3b1ea1df354529cb6ba103a33e18d3`](https://github.com/vercel/sandbox/commit/184cd42d8d3b1ea1df354529cb6ba103a33e18d3), [`451c42efb94ab9c9dc330b4742071ac01008044d`](https://github.com/vercel/sandbox/commit/451c42efb94ab9c9dc330b4742071ac01008044d)]:
  - @vercel/sandbox@1.9.1

## 2.5.6

### Patch Changes

- Updated dependencies [[`957eda3c1b03035a672bfdeb0addf52c3c78f837`](https://github.com/vercel/sandbox/commit/957eda3c1b03035a672bfdeb0addf52c3c78f837)]:
  - @vercel/sandbox@1.9.0

## 2.5.5

### Patch Changes

- Updated dependencies [[`ac49096ea505d658d6e255780c663765e7a309af`](https://github.com/vercel/sandbox/commit/ac49096ea505d658d6e255780c663765e7a309af)]:
  - @vercel/sandbox@1.8.1

## 2.5.4

### Patch Changes

- Add `--env/-e` support to `sandbox create` to set default environment variables inherited by sandbox commands. ([#70](https://github.com/vercel/sandbox/pull/70))

- Updated dependencies [[`3aee2c734fc470fe41ee0c1fd9f4db6b83b3dcdc`](https://github.com/vercel/sandbox/commit/3aee2c734fc470fe41ee0c1fd9f4db6b83b3dcdc)]:
  - @vercel/sandbox@1.8.0

## 2.5.3

### Patch Changes

- Add `--vcpus` flag to `create` and `run` commands for configuring sandbox resources. ([#65](https://github.com/vercel/sandbox/pull/65))

- Fix copying files to local path when not already present ([#64](https://github.com/vercel/sandbox/pull/64))

## 2.5.2

### Patch Changes

- Fix 400 errors on interactions (connect, run-command, etc) ([#62](https://github.com/vercel/sandbox/pull/62))

- Updated dependencies [[`b35a70030c0c58da49410aa599e1b2eecaad0438`](https://github.com/vercel/sandbox/commit/b35a70030c0c58da49410aa599e1b2eecaad0438)]:
  - @vercel/sandbox@1.7.1

## 2.5.1

### Patch Changes

- Fix 400 errors on interactions (connect, run-command, etc) ([#60](https://github.com/vercel/sandbox/pull/60))

## 2.5.0

### Minor Changes

- Add resource usage for stopped sandboxes. ([#54](https://github.com/vercel/sandbox/pull/54))
  Add blocking mode for `stop` function.

### Patch Changes

- Update to use `@vercel/oidc@3.2.0` utilities, removing duplicate auth logic and the local `JwtExpiry` class ([#34](https://github.com/vercel/sandbox/pull/34))

- Updated dependencies [[`376a098243dddcee56c657b97856a0cd199113e0`](https://github.com/vercel/sandbox/commit/376a098243dddcee56c657b97856a0cd199113e0), [`46f0ed22f7128355942037321df70dc93481a50d`](https://github.com/vercel/sandbox/commit/46f0ed22f7128355942037321df70dc93481a50d), [`659c40e719b21740024ede84c176257714f0086b`](https://github.com/vercel/sandbox/commit/659c40e719b21740024ede84c176257714f0086b), [`35195578e5b5f68e7f9574b728ca7ff350bbad64`](https://github.com/vercel/sandbox/commit/35195578e5b5f68e7f9574b728ca7ff350bbad64)]:
  - @vercel/sandbox@1.7.0

## 2.4.0

### Minor Changes

- Add `sandbox snapshots get <snapshot_id>` command to retrieve details of a specific snapshot ([#44](https://github.com/vercel/sandbox/pull/44))

- Add support for custom/infinite snapshots expiration ([#36](https://github.com/vercel/sandbox/pull/36))

### Patch Changes

- Fix table output not using the same width for each row ([#45](https://github.com/vercel/sandbox/pull/45))

- change help format to match Vercel CLI h/t @allenzhou101 ([#47](https://github.com/vercel/sandbox/pull/47))

- Updated dependencies [[`5b5f488db3fe7b8a7dad5d784617c5787e9ac1c0`](https://github.com/vercel/sandbox/commit/5b5f488db3fe7b8a7dad5d784617c5787e9ac1c0)]:
  - @vercel/sandbox@1.6.0

## 2.3.0

### Minor Changes

- Use new model for network-policies ([#33](https://github.com/vercel/sandbox/pull/33))

### Patch Changes

- Add aborted status to sandboxes ([`863637edae310f867c224cbd60958edda51f51a5`](https://github.com/vercel/sandbox/commit/863637edae310f867c224cbd60958edda51f51a5))

- Updated dependencies [[`d36a202fbfa227d1b31b3bab83de510caad9afc9`](https://github.com/vercel/sandbox/commit/d36a202fbfa227d1b31b3bab83de510caad9afc9), [`8a2d58d5a87a7a53bae1fad705538bbbbc1cffef`](https://github.com/vercel/sandbox/commit/8a2d58d5a87a7a53bae1fad705538bbbbc1cffef), [`be9a26007aa51c735f6513f9bd78acceec6aec1c`](https://github.com/vercel/sandbox/commit/be9a26007aa51c735f6513f9bd78acceec6aec1c), [`863637edae310f867c224cbd60958edda51f51a5`](https://github.com/vercel/sandbox/commit/863637edae310f867c224cbd60958edda51f51a5)]:
  - @vercel/sandbox@1.5.0

## 2.2.0

### Minor Changes

- - `sandbox ssh <sandbox_id>` is now `sandbox connect <sandbox_id>`. Aliases are: `shell`, `ssh` for backward compact ([#27](https://github.com/vercel/sandbox/pull/27))
  - `sandbox sh` is now `sandbox create --connect`

  If the user runs `sandbox sh ...`, we also try to remap automatically to `sandbox create --connect` and print a warning

### Patch Changes

- parse API error response message from JSON body ([#24](https://github.com/vercel/sandbox/pull/24))

- Updated dependencies [[`c666c245aa1af3bd1e1b516dc6d4620b04576c35`](https://github.com/vercel/sandbox/commit/c666c245aa1af3bd1e1b516dc6d4620b04576c35)]:
  - @vercel/sandbox@1.4.1

## 2.1.0

### Minor Changes

- Add support for network policies ([#22](https://github.com/vercel/sandbox/pull/22))

### Patch Changes

- Updated dependencies [[`a29131ecd3c7479b6eac5e2f2f0225523d41011b`](https://github.com/vercel/sandbox/commit/a29131ecd3c7479b6eac5e2f2f0225523d41011b)]:
  - @vercel/sandbox@1.4.0

## 2.0.4

### Patch Changes

- Display team and project info in a framed format after sandbox creation ([#18](https://github.com/vercel/sandbox/pull/18))

## 2.0.3

### Patch Changes

- use a new OIDC token when refreshed, instead of relying on the old OIDC token pre-refresh ([#13](https://github.com/vercel/sandbox/pull/13))

- Updated dependencies [[`01c8a27a874b772e7819051176a1345153d49e03`](https://github.com/vercel/sandbox/commit/01c8a27a874b772e7819051176a1345153d49e03)]:
  - @vercel/sandbox@1.3.2

## 2.0.2

### Patch Changes

- Add support for snapshots: ([#6](https://github.com/vercel/sandbox/pull/6))
  ```
  sandbox snapshot --stop <sandbox-id>
  sandbox create --snapshot <snapshot-id>
  sandbox snapshots list
  sandbox snapshot delete <snapshot-id>
  ```
