# @vercel/sandbox

## 5.4.2

### Patch Changes

- Update `@vercel/oidc` to 6.0.7 and `@vercel/detect-agent` to 2.0.2, and require `@vercel/drives` 1.3.2 or later, so `@vercel/sandbox` installs under pnpm's `trustPolicy: no-downgrade` without exemptions. ([#589](https://github.com/vercel/sandbox/pull/589))

- Update `tar-stream` to 3.3.0 and `@types/tar-stream` to 3.1.5. ([#531](https://github.com/vercel/sandbox/pull/531))

## 5.4.1

### Patch Changes

- Allow minor and patch updates to `@vercel/drives`. ([#579](https://github.com/vercel/sandbox/pull/579))

- Update `@vercel/oidc` to 6.0.3 so the Sandbox SDK and CLI can refresh local project tokens with a DPoP login. ([#578](https://github.com/vercel/sandbox/pull/578))

## 5.4.0

### Minor Changes

- Add experimental `credentials: { github: [...] }` to `Sandbox.create`, so a sandbox can use Git and the GitHub API on your repositories with Vercel managed credentials and no GitHub token inside the sandbox. Each entry lists the allowed `actions` and can specify `repositories` and an `actAs` GitHub account. The SDK exports `SANDBOX_GITHUB_CREDENTIAL_ACTIONS`, the list of supported actions, and `@vercel/sandbox-mock` re-exports it. ([#485](https://github.com/vercel/sandbox/pull/485))

- Expose `baseUrl` option (and `VERCEL_SANDBOX_API_URL` fallback) on `Sandbox` and `Snapshot` API calls to target custom endpoints such as local sandbox daemons or proxies. Tokens for custom origins are treated as opaque (never refreshed via `@vercel/oidc` or populated from ambient `.vercel/` project links and CLI logins). ([#544](https://github.com/vercel/sandbox/pull/544))

### Patch Changes

- Allow `VERCEL_TOKEN` (with `VERCEL_ORG_ID` or `VERCEL_TEAM_ID`, and `VERCEL_PROJECT_ID`) to authenticate in interactive terminals as well as non-interactive/CI environments, including when targeting a custom `baseUrl` or `VERCEL_SANDBOX_API_URL`. ([#562](https://github.com/vercel/sandbox/pull/562))

- Make `repositories` optional in GitHub credentials. In `Sandbox.create`, it defaults to the repository identified in `source.url`. The CLI accepts the same format in `--credentials-file`. ([#573](https://github.com/vercel/sandbox/pull/573))

- `sandbox.delete()` now waits for the current session to stop and release its attached drives, matching `sandbox.stop()`. A drive can be mounted on a new sandbox as soon as `delete()` resolves, instead of failing with `409 drive_attached`. Deleting a running sandbox takes longer as a result. ([#559](https://github.com/vercel/sandbox/pull/559))

## 5.3.1

### Patch Changes

- `persistent` no longer accepts `"processes"`. It belongs to a beta that isn't open yet. The mock treats `persistent` as a plain boolean again. ([#563](https://github.com/vercel/sandbox/pull/563))

- Update `@vercel/drives` to 1.2.5. ([#565](https://github.com/vercel/sandbox/pull/565))

## 5.3.0

### Minor Changes

- Add `credentials: { aiGateway: true }` to `Sandbox.create` and `--credentials=ai-gateway` to `create`, `run`, and `sh`, so code in a sandbox can call Vercel AI Gateway as the sandbox's project with no API key inside the sandbox. ([#539](https://github.com/vercel/sandbox/pull/539))

- Add `sandbox.credentials`, the Vercel managed credentials a sandbox has configured, and show them as a "Credentials" row in `sandbox config list`. ([#560](https://github.com/vercel/sandbox/pull/560))

- Stream file uploads in `sandbox cp` to reduce memory use and support streamed uploads in the sandbox mock. ([#549](https://github.com/vercel/sandbox/pull/549))

### Patch Changes

- Stop upload compression when the caller cancels and preserve the original cancellation error. Close discarded responses before retrying buffered uploads. ([#549](https://github.com/vercel/sandbox/pull/549))

## 5.2.0

### Minor Changes

- When the `sandbox` CLI finds no other credential, it uses `VERCEL_TOKEN`, with the team from `VERCEL_ORG_ID` (or `VERCEL_TEAM_ID`) and the project from `VERCEL_PROJECT_ID`, and in CI it exits with an error instead of starting a login. The SDK reads the same three variables where it can't prompt for a login. Setups that authenticate today behave as before. ([#522](https://github.com/vercel/sandbox/pull/522))

- Add support for long-lived, read-only named drives snapshots. ([#529](https://github.com/vercel/sandbox/pull/529))

  Ephemeral, read-only snapshots with `drive.snapshot()` are still supported, but are discarded immediately after unmount.
  Named snapshots can be preserved for as long as needed and forked back into new writable drives.

  ```ts
  import { Drive } from "@vercel/drives";
  import { Sandbox } from "@vercel/sandbox";

  const drive = await Drive.getOrCreate({ name: "cache" });
  const snapshot = await drive.snapshot({ name: "snapshot-name" });

  await Sandbox.create({
    mounts: {
      "/data": snapshot,
    },
  });
  ```

  You can list, delete, or fork drives snapshots into a new writable drive:

  ```ts
  // Create a read-write fork of a read-only snapshot
  const newDrive = await snapshot.fork({ name: "snapshot-fork" });

  // Delete a snapshot
  await snapshot.delete();
  // List all snapshots of a drive
  await drive.listSnapshots();
  ```

## 5.1.0

### Minor Changes

- `persistent` also accepts `"processes"`, which makes the sandbox persistent and keeps its running processes across a stop. It is in beta and needs to be enabled for the team. ([#510](https://github.com/vercel/sandbox/pull/510))

- Add `architecture` to `Sandbox.create` and `--architecture` to `create`, `run`, and `sh`, to choose `amd64` or `arm64` for a sandbox. `sandbox.architecture` reports the architecture a sandbox runs on, and `sandbox ls` shows it in an `ARCH` column. ([#490](https://github.com/vercel/sandbox/pull/490))

### Patch Changes

- Update `@vercel/detect-agent` to 1.2.7. ([#475](https://github.com/vercel/sandbox/pull/475))

- `sandbox.update()` passes private `__` parameters to the API, as `Sandbox.create()` and `Sandbox.fork()` do. ([#510](https://github.com/vercel/sandbox/pull/510))

## 5.0.0

### Major Changes

- `defineSandboxProxy` now accepts only sandboxes of the proxy's own project, read from `VERCEL_PROJECT_ID`. Requests from other sandboxes go to the invalid request handler (403 by default). ([#501](https://github.com/vercel/sandbox/pull/501))

  Pass `allow` to decide which sandboxes may use the proxy. It replaces the own-project rule, so include every check you need:

  ```ts
  defineSandboxProxy(handler, {
    allow: (sandbox) =>
      sandbox.projectId === "prj_123" || sandbox.teamId === "team_123",
  });
  ```

  A proxy with no `VERCEL_PROJECT_ID`, such as one outside Vercel or in a project with system environment variables disabled, rejects every sandbox until it has an `allow`.

  The second argument is now an options object, so move a custom invalid request handler to `onInvalidRequest`:

  ```ts
  defineSandboxProxy(handler, {
    onInvalidRequest: (request, error) =>
      new Response("Forbidden", { status: 403 }),
  });
  ```

  The default invalid request handler now logs why a request was rejected, and the request passed to the handler no longer includes the `x-vercel-oidc-token` header.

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

- Add `expiryNotificationLeadTime` to `Sandbox.create`, `Sandbox.fork` and `sandbox.update`, and expose it on `Sandbox`. It sets how long before a session times out, in milliseconds, the `sandbox.session.expiring` webhook is sent. Expose why a session stopped as `Session.stopReason`. ([#499](https://github.com/vercel/sandbox/pull/499))

## 4.1.0

### Minor Changes

- Re-export the `Drive` class from the new standalone `@vercel/drives` package ([#497](https://github.com/vercel/sandbox/pull/497))

## 4.0.0

### Major Changes

- Update Undici to version 8, and use it instead of the Node.js' bundled Undici for API requests. ([#456](https://github.com/vercel/sandbox/pull/456))
  This also enables HTTP/2, which reuses connections and improves performance.

  The minimum required Node.js version is now 22.19.0.

### Minor Changes

- Add `credentials: { npm: true }` to `Sandbox.create` and `--credentials=npm` to `create`, `run`, and `sh`, so a sandbox can install your team's private npm packages with Vercel managed credentials injected into the sandbox network policy. `--credentials` takes a comma-separated list, so later credential types share the same flag. ([#453](https://github.com/vercel/sandbox/pull/453))

- Add `--network-policy-file <FILE>` (use `-` for stdin) to `create`, `run`, `sh`, `fork`, and `config network-policy`. It takes the whole network policy as JSON in the SDK's `NetworkPolicy` shape, so the CLI can express any rule the SDK can, such as a request header limited to `GET` and `HEAD`. The SDK exports `parseNetworkPolicy`, which validates untrusted input with the same rules as `Sandbox.create`, rejects unknown keys, and never includes values in its errors. `@vercel/sandbox-mock` re-exports both. ([#417](https://github.com/vercel/sandbox/pull/417))

### Patch Changes

- Send API requests to `https://api.vercel.com` instead of `https://vercel.com/api`, removing an extra edge hop from every request. ([#452](https://github.com/vercel/sandbox/pull/452))

- Skip the per-request OIDC token check while the current token is more than 5 minutes from expiring, and share one refresh between concurrent requests. ([#448](https://github.com/vercel/sandbox/pull/448))

- Update `zod` to v4.6.7. ([#450](https://github.com/vercel/sandbox/pull/450))

## 3.9.1

### Patch Changes

- Update README intro to reflect persistent-by-default sandboxes. ([#408](https://github.com/vercel/sandbox/pull/408))

## 3.9.0

### Patch Changes

- Apply network policy changes to active sessions before saving configuration and tags, and surface live policy failures so tags cannot incorrectly indicate that a failed policy update succeeded. ([#400](https://github.com/vercel/sandbox/pull/400))

  Skip live network policy updates for sessions that are already stopping so configuration can still be saved for the next session.

- Stdin writes now always send an offset, and a timed-out write that reports no progress is treated as stalled. ([#381](https://github.com/vercel/sandbox/pull/381))

## 3.8.0

### Minor Changes

- Add a new `onStart` hook on `sandbox.runCommand({ ... })` to be notified when a command is started when not using `detached: true` ([#384](https://github.com/vercel/sandbox/pull/384))

## 3.7.0

### Minor Changes

- Add opt-in stdin for commands. Pass `stdin: true` to a detached `runCommand`, then use `command.writeStdin(data)` and `command.closeStdin()` while it runs, or pass a `Readable` such as `process.stdin` to have it piped to the command. ([#365](https://github.com/vercel/sandbox/pull/365))

### Patch Changes

- Update `@vercel/oidc` to v4. ([#375](https://github.com/vercel/sandbox/pull/375))

## 3.6.1

### Patch Changes

- Preserve UTF-8 characters split across command and log stream chunks so recovery does not skip new output. ([#374](https://github.com/vercel/sandbox/pull/374))

- Recover from interrupted command wait and log connections, including streams ending with incomplete JSON records, without rerunning commands or duplicating output. ([#374](https://github.com/vercel/sandbox/pull/374))

## 3.6.0

### Minor Changes

- Add a new `Drive.get` method to retrieve an existing drive by name. ([#367](https://github.com/vercel/sandbox/pull/367))

- Add a new `drive.fork({ name })` API that forks and returns a new `Drive`, inheriting the parent drive's data, max size and region. ([#369](https://github.com/vercel/sandbox/pull/369))

## 3.5.1

### Patch Changes

- Forward Drive mounts when forking a sandbox. ([#348](https://github.com/vercel/sandbox/pull/348))

## 3.5.0

### Minor Changes

- Add support for attaching sandboxes to Secure Compute networks: ([#329](https://github.com/vercel/sandbox/pull/329))
  - In the CLI, use `sandbox create --network-id ID` with your Secure Compute network id
  - In the SDK, use `Sandbox.create({ networkId: 'ID' })` with your Secure Compute network id

## 3.4.0

### Minor Changes

- Add `response` to network policy rules, so a rule can be answered by the sandbox proxy instead of being sent to the destination. A trailing `response` rule with no `match` answers whatever the earlier rules did not claim, which restricts an allowed domain to specific paths without running your own proxy. ([#328](https://github.com/vercel/sandbox/pull/328))

- Tag API requests with the AI agent driving the process, when one is ([#320](https://github.com/vercel/sandbox/pull/320))
  detected via `detect-agent`, as an `agent/<name>` phrase in the user-agent
  header. No agent detected means no change to the header. The SDK sends no
  telemetry events; this is request metadata only.

### Patch Changes

- Resume sessions through the API when they are stopping or snapshotting instead of polling indefinitely for a terminal status. ([#344](https://github.com/vercel/sandbox/pull/344))

- Stabilize sandbox integration tests by isolating sandbox-list queries and cleanup, and remove an obsolete sudo PATH assertion. ([#346](https://github.com/vercel/sandbox/pull/346))

## 3.3.0

### Minor Changes

- Add support for [Drives](https://vercel.com/docs/sandbox/concepts/drives), persistent storage that can store TBs of data and be mounted on sandboxes at a specific path. Drives support point-in-time, read-only snapshots. ([#285](https://github.com/vercel/sandbox/pull/285))

  Get started by creating a drive, then mount it on a sandbox:

  ```ts
  import { Sandbox, Drive } from "@vercel/sandbox";

  const drive = await Drive.getOrCreate({ name: "workspace-cache" });

  // Mount as read-write once
  const sandbox = await Sandbox.create({
    name: "my-sandbox",
    mounts: {
      "/data": drive,
    },
  });
  ```

  Create a snapshot to mount the same drive on multiple sandboxes at a time:

  ```ts
  import { Sandbox, Drive } from "@vercel/sandbox";

  const drive = await Drive.getOrCreate({ name: "shared" });

  // Mount many snapshots of the same drive
  const firstReader = await Sandbox.create({
    name: "reader-1",
    mounts: {
      "/data": drive.snapshot(),
    },
  });
  const secondReader = await Sandbox.create({
    name: "reader-2",
    mounts: {
      "/data": drive.snapshot(),
    },
  });
  ```

  Read the documentation to learn more: https://vercel.com/docs/sandbox/concepts/drives

## 3.2.2

### Patch Changes

- Update region hints to cover all 19 Vercel regions. ([#326](https://github.com/vercel/sandbox/pull/326))

## 3.2.1

### Patch Changes

- Reject multiple `tags` filters on `Sandbox.list()` at the type level. The API supports filtering by a single tag, so passing more than one key in `tags` is now a compile-time error instead of a 400 from the API. ([#312](https://github.com/vercel/sandbox/pull/312))

## 3.2.0

### Minor Changes

- Add a `deleteOrphanSnapshots` option when deleting a sandbox. ([#316](https://github.com/vercel/sandbox/pull/316))

  Deleting a persistent sandbox left all of its snapshots alive until they expired. `sandbox.delete({ deleteOrphanSnapshots: true })` in the SDK and `sandbox remove <name> --delete-orphan-snapshots` in the CLI now also delete the snapshots of that sandbox that no other sandbox uses. It defaults to `false`, so the existing behaviour is unchanged.

## 3.1.0

### Minor Changes

- Add multi-region support: ([#301](https://github.com/vercel/sandbox/pull/301))

  - New `region` and `failoverRegions` options on sandbox create, fork, and update (SDK), with matching flags on `sandbox create`, `fork`, `run`, `sh`, and the `sandbox config region` / `sandbox config failover-regions` commands (CLI).
  - New `failoverRegions` getter on `Sandbox` and `regions` getter on `Snapshot`.
  - Regions are now shown in `sandbox ls`, `sessions list`, `snapshots list`/`get`, `sandbox config list`, and the create/fork summary.

- `Sandbox.region` and `Sandbox.failoverRegions` no longer return `undefined`: the getters now report the platform defaults (`iad1` and `[]`) when the API omits the fields, so their types are `string` and `string[]`. The new `DEFAULT_SANDBOX_REGION` export makes the default region readable. ([#301](https://github.com/vercel/sandbox/pull/301))

### Patch Changes

- Update `defineSandboxProxy` to limit the JWKS issuer cache size to prevent unbounded memory usage. ([#309](https://github.com/vercel/sandbox/pull/309))

## 3.0.1

### Patch Changes

- Surface the server's error message in `APIError.message`. Failed API requests previously reported only `Status code 400 is not ok`, hiding the actionable detail (e.g. ``Invalid request: `ports` should NOT have more than 15 items.``) in `error.json`. The message now includes it directly. ([#291](https://github.com/vercel/sandbox/pull/291))

- Correct the `ports` option JSDoc: the limit is 15 ports (matching the docs and API validation), not 4. ([#292](https://github.com/vercel/sandbox/pull/292))

- Correct the `resume` option JSDoc on `Sandbox.get` and `Sandbox.getOrCreate`: the default is `false` (the client omits the param and the API defaults to not resuming), not `true`. A stopped persistent sandbox still auto-resumes on the first SDK call that needs a running session. ([#293](https://github.com/vercel/sandbox/pull/293))

## 3.0.0

### Major Changes

- Add support for Vercel Managed Images and deprecate the `runtime` option in the SDK and CLI. Runtime-based creation remains supported through the legacy v2 API; image-based and default creation use the v3 API. Passing both `runtime` and `image` is an error. ([#276](https://github.com/vercel/sandbox/pull/276))

  Sandboxes that do not specify an image now use `vercel/sandbox/universal`. The previous default was the `node24` runtime on Amazon Linux 2023. The new default is based on Ubuntu and includes Node.js 24, Bun, Python 3.14, coding agents, and common development and debugging tools.

  Existing `runtime` calls continue to work, it's recommended to migrate to Vercel managed images when possible:

  - Not using `runtime`: omit `image` to use the new Universal image, or set `image: "vercel/sandbox/node:24"` for an Ubuntu-based Node.js equivalent to the previous default.
  - Using `runtime: "node22"`: use `image: "vercel/sandbox/node:22"` for an Ubuntu-based equivalent.
  - Using `runtime: "node24"`: use `image: "vercel/sandbox/node:24"` for an Ubuntu-based equivalent.
  - Using `runtime: "node26"`: use `image: "vercel/sandbox/node:26"` for an Ubuntu-based equivalent.
  - Using `runtime: "python3.13"`: use `image: "vercel/sandbox/python:3.14"` for an Ubuntu-based equivalent, and note the Python version upgrade.

## 2.9.2

### Patch Changes

- Respect `Retry-After` when the value is up to 20 seconds. `Retry-After` values greater than 20 seconds will throw back the response to the client. ([#270](https://github.com/vercel/sandbox/pull/270))

## 2.9.1

### Patch Changes

- Add support for shared VCR images ([#265](https://github.com/vercel/sandbox/pull/265))

## 2.9.0

### Minor Changes

- Support the sandbox fork API. Instead of implementing fork on the client-side, `Sandbox.fork()` now calls the `POST /v2/sandboxes/:name/fork` endpoint, which copies the source sandbox's env (and image) server-side. ([#259](https://github.com/vercel/sandbox/pull/259))

## 2.8.0

### Patch Changes

- Add `@vercel/sandbox-mock`, a drop-in mock for `@vercel/sandbox` backed by `just-bash`. Rather than reimplementing the SDK surface, it runs the real `@vercel/sandbox` classes against an in-memory implementation of the `/v2/sandboxes` HTTP API injected through the SDK's `fetch` seam — so command execution, filesystem, multi-user/group management, snapshots, and forking all exercise the real SDK code. Commands run locally via `just-bash` against an in-memory filesystem, and `command()`/`setupSandbox()` let tests stub the output of commands `just-bash` can't run. ([#245](https://github.com/vercel/sandbox/pull/245))

  As part of this, `Snapshot.get` now forwards a custom `fetch` (via `WithFetchOptions`), matching `Snapshot.list` and `Snapshot.tree`. Previously it always used the global `fetch`, so an injected client — such as the mock — could not intercept the request.

## 2.7.1

### Patch Changes

- Reduce default API call retries ([#254](https://github.com/vercel/sandbox/pull/254))

## 2.7.0

### Minor Changes

- Expose the source `image` of a sandbox as a property on `Sandbox`, populated when the sandbox was created from a container image ([#253](https://github.com/vercel/sandbox/pull/253))

### Patch Changes

- Clarify that network policies can only contain one of `transform` or `forwardURL` ([#251](https://github.com/vercel/sandbox/pull/251))

## 2.6.1

### Patch Changes

- Expose a typed error when creating a sandbox user whose username already exists. ([#250](https://github.com/vercel/sandbox/pull/250))

## 2.6.0

### Minor Changes

- Add multi-user and group management: `createUser`, `asUser`, `createGroup`, `addUserToGroup`, and `removeUserFromGroup` on the `Sandbox` class, plus a `SandboxUser` class that scopes command and file operations to a specific user's context ([#116](https://github.com/vercel/sandbox/pull/116))

## 2.5.0

### Minor Changes

- Commands now surface how long they took to execute with the `durationMs` field ([#243](https://github.com/vercel/sandbox/pull/243))

## 2.4.0

### Minor Changes

- Report the live timeout deadline of running sandboxes. `Sandbox.list` and `Sandbox.get` now expose `expiresAt`, reflecting the current session's deadline including any timeout extensions, and `sandbox list` renders it in the `TIMEOUT` column. `Sandbox.update({ timeout })` (and `sandbox config timeout`) now also extends the currently running session so an increased timeout takes effect immediately instead of only applying to future sessions. ([#239](https://github.com/vercel/sandbox/pull/239))

## 2.3.0

### Minor Changes

- Support creating a sandbox from a custom image via the new `image` option on `Sandbox.create` and the `--image` flag on `sandbox create` / `sandbox run`. ([#232](https://github.com/vercel/sandbox/pull/232))

### Patch Changes

- Single API call to run, wait and get logs of command ([#223](https://github.com/vercel/sandbox/pull/223))

## 2.2.1

### Patch Changes

- Fix scope inference failing with a raw Zod validation error. Teams missing `updatedAt` are now kept and malformed team entries are skipped. The CLI also no longer leaks raw validation details when scope can't be determined, showing a friendly hint instead. OAuth response parse failures are masked the same way. ([#225](https://github.com/vercel/sandbox/pull/225))

## 2.2.0

### Minor Changes

- Move the interactive shell server out of the sandbox and into the sandbox-controller. `sandbox connect`/`ssh` (CLI) and the new `Sandbox.openInteractive()` (SDK) now request a WebSocket URL and token from the API and connect to the controller-hosted PTY, instead of installing and bootstrapping the `vc-interactive-server` binary inside the sandbox at connect time. This removes the bundled server binary along with the `@vercel/pty-tunnel` and `@vercel/pty-tunnel-server` packages. ([#222](https://github.com/vercel/sandbox/pull/222))

### Patch Changes

- Upgrade Zod to v4 and update validators for Zod 4 compatibility. ([#219](https://github.com/vercel/sandbox/pull/219))

## 2.1.1

### Patch Changes

- Update Undici version to fix incompatibility with Node.js 26 ([#220](https://github.com/vercel/sandbox/pull/220))

## 2.1.0

### Minor Changes

- Add `timeoutMs` to `runCommand` (SDK) and a `--timeout <duration>` flag to `sandbox exec` (CLI). ([#212](https://github.com/vercel/sandbox/pull/212))

## 2.0.2

### Patch Changes

- Show the current snapshot's siblings in `snapshots tree`. The tree now reads the API's `anchor` node so snapshots sharing the current snapshot's parent are listed, and siblings are rendered by snapshot ID instead of source session ID. ([#211](https://github.com/vercel/sandbox/pull/211))

## 2.0.1

### Patch Changes

- Add `updatedAt` getter to the `Snapshot` class ([#208](https://github.com/vercel/sandbox/pull/208))

## 2.0.0

### Major Changes

- Introduce named and long-lived sandboxes ([#177](https://github.com/vercel/sandbox/pull/177))

### Minor Changes

- Add L7 request matchers and forward URLs support to network policy rules. ([#177](https://github.com/vercel/sandbox/pull/177))

- Support pagination (CLI and SDK) when listing sandboxes, snapshots, sessions ([#177](https://github.com/vercel/sandbox/pull/177))

- Add `defineSandboxProxy` helper in `@vercel/sandbox/proxy` to easily implement network policies forwarding rules ([#188](https://github.com/vercel/sandbox/pull/188))

- Rename sandbox to session, namedSandbox to sandbox ([#177](https://github.com/vercel/sandbox/pull/177))

- Support keepLastSnapshots feature for CLI and SDK ([#193](https://github.com/vercel/sandbox/pull/193))

- Add sandbox port replacement support through `update`. ([#177](https://github.com/vercel/sandbox/pull/177))

- Support default snapshot expiration for persistent sandboxes ([#177](https://github.com/vercel/sandbox/pull/177))

- Refactor the sandbox update and deprecate old network-policy update ([#177](https://github.com/vercel/sandbox/pull/177))

- Support a new method: Sandbox.getOrCreate() ([#177](https://github.com/vercel/sandbox/pull/177))

- Rename snapshotOnShutdown to persistent ([#177](https://github.com/vercel/sandbox/pull/177))

- Automatically scale memory to vcpu when updating ([#177](https://github.com/vercel/sandbox/pull/177))

- Move to cursor pagination. Support new sortyBy parameter for lists. Support new statusUpdatedAt filter ([#177](https://github.com/vercel/sandbox/pull/177))

- Add `Sandbox.fork(...)` to the SDK and `sandbox fork <source>` to the CLI for forking an existing sandbox into a new one. ([#205](https://github.com/vercel/sandbox/pull/205))

- Remove support for blocking parameter in .stop() and default to always blocking. Improve CLI output when stopping a sandbox. ([#177](https://github.com/vercel/sandbox/pull/177))

- Lists now unwrap the json and return the items and pagination fields directly ([#177](https://github.com/vercel/sandbox/pull/177))

- Support new onResume parameter in Sandbox.create and Sandbox.get ([#177](https://github.com/vercel/sandbox/pull/177))

- Support snapshot tree pagination ([#191](https://github.com/vercel/sandbox/pull/191))

### Patch Changes

- Add support for tags ([#177](https://github.com/vercel/sandbox/pull/177))

- Fix an 422 error when trying to resume a sandbox after snapshotting ([#177](https://github.com/vercel/sandbox/pull/177))

- Add Node 26 support. ([#177](https://github.com/vercel/sandbox/pull/177))

- Add support for patch + delete v2 endpoints for named sandboxes. ([#177](https://github.com/vercel/sandbox/pull/177))

- Fix `readFile` writing the API error JSON into the destination when the file response is not an octet-stream. The SDK now rejects any non-`application/octet-stream` response (including 2xx with a JSON error body) instead of piping it verbatim to the caller's stream. ([#202](https://github.com/vercel/sandbox/pull/202))

- Fix bug where the first ssh connection hang ([#177](https://github.com/vercel/sandbox/pull/177))

- Support updading current-snapshot-id of an existing sandbox ([#177](https://github.com/vercel/sandbox/pull/177))

- Fix JsDocs, messages and double-error message bug ([#177](https://github.com/vercel/sandbox/pull/177))

## 2.0.0-beta.24

### Minor Changes

- Add `Sandbox.fork(...)` to the SDK and `sandbox fork <source>` to the CLI for forking an existing sandbox into a new one. The fork copies as many config parameters as the server exposes — `resources` (vcpus), `timeout`, `networkPolicy`, `tags`, `ports`, `persistent`, `snapshotExpiration`, `keepLastSnapshots` — and lets the caller override any of them. Environment variables are not copied (encrypted server-side) and must be re-supplied via `env` / `--env`. ([#205](https://github.com/vercel/sandbox/pull/205))

  **Breaking**: removed `sandbox create --sandbox-snapshot <name>` and `Snapshot.fromSandbox(name)`. Use `sandbox fork <name>` / `Sandbox.fork({ sourceSandbox: name })` instead. Raw snapshot IDs are still supported via `sandbox create --snapshot <id>` and `Sandbox.create({ source: { type: "snapshot", snapshotId } })`.

## 2.0.0-beta.23

### Patch Changes

- Fix `readFile` writing the API error JSON into the destination when the file response is not an octet-stream. The SDK now rejects any non-`application/octet-stream` response (including 2xx with a JSON error body) instead of piping it verbatim to the caller's stream. ([#202](https://github.com/vercel/sandbox/pull/202))

## 2.0.0-beta.22

### Minor Changes

- Add `defineSandboxProxy` helper in `@vercel/sandbox/proxy` to easily implement network policies forwarding rules ([#188](https://github.com/vercel/sandbox/pull/188))

- Support snapshot tree pagination ([#191](https://github.com/vercel/sandbox/pull/191))

## 2.0.0-beta.21

### Minor Changes

- Support keepLastSnapshots feature for CLI and SDK ([#193](https://github.com/vercel/sandbox/pull/193))

## 2.0.0-beta.20

### Minor Changes

- Support new CLI --sandbox-snapshot parameter and new SDK static method Snapshot.fromSandbox(<sandbox-name>) ([#189](https://github.com/vercel/sandbox/pull/189))

- Add sandbox port replacement support through `update`. ([#177](https://github.com/vercel/sandbox/pull/177))

## 2.0.0-beta.19

### Patch Changes

- Add Node 26 support. ([#181](https://github.com/vercel/sandbox/pull/181))

## 2.0.0-beta.18

### Minor Changes

- Add L7 request matchers and forward URLs support to network policy rules. ([#173](https://github.com/vercel/sandbox/pull/173))

## 2.0.0-beta.17

### Minor Changes

- Support pagination (CLI and SDK) when listing sandboxes, snapshots, sessions

## 2.0.0-beta.16

### Minor Changes

- Support a new method: Sandbox.getOrCreate()

## 2.0.0-beta.15

### Minor Changes

- Remove support for blocking parameter in .stop() and default to always blocking. Improve CLI output when stopping a sandbox.

## 2.0.0-beta.14

### Patch Changes

- Support updading current-snapshot-id of an existing sandbox

## 2.0.0-beta.13

### Minor Changes

- Support new onResume parameter in Sandbox.create and Sandbox.get

## 2.0.0-beta.12

### Minor Changes

- Rebase from main

## 2.0.0-beta.11

### Patch Changes

- Fix an 422 error when trying to resume a sandbox after snapshotting

## 2.0.0-beta.10

### Minor Changes

- Support default snapshot expiration for persistent sandboxes

## 2.0.0-beta.9

### Minor Changes

- Move to cursor pagination. Support new sortyBy parameter for lists. Support new statusUpdatedAt filter

## 2.0.0-beta.8

### Patch Changes

- Fix an error with resuming while reading a file

## 2.0.0-beta.7

### Patch Changes

- Fix bug where the first ssh connection hang ([#98](https://github.com/vercel/sandbox/pull/98))

- Fix JsDocs, messages and double-error message bug ([#94](https://github.com/vercel/sandbox/pull/94))

## 2.0.0-beta.6

### Minor Changes

- Lists now unwrap the json and return the items and pagination fields directly ([#92](https://github.com/vercel/sandbox/pull/92))

### Patch Changes

- Add support for tags

## 2.0.0-beta.5

### Minor Changes

- Rename sandbox to session, namedSandbox to sandbox

## 2.0.0-beta.4

### Patch Changes

- Add support for patch + delete v2 endpoints for named sandboxes. ([#85](https://github.com/vercel/sandbox/pull/85))

## 2.0.0-beta.3

### Minor Changes

- Automatically scale memory to vcpu when updating

## 2.0.0-beta.2

### Minor Changes

- Refactor the sandbox update and deprecate old network-policy update

## 2.0.0-beta.1

### Minor Changes

- Rename snapshotOnShutdown to persistent

## 2.0.0-beta.0

### Major Changes

- Introduce named and long-lived sandboxes ([`7407ec9ec419144ae49b0eb2704cb5cf2267b7f3`](https://github.com/vercel/sandbox/commit/7407ec9ec419144ae49b0eb2704cb5cf2267b7f3))

## 1.10.2

### Patch Changes

- Add Node 26 support. ([#179](https://github.com/vercel/sandbox/pull/179))

## 1.10.1

### Patch Changes

- Update auth API base URL ([#166](https://github.com/vercel/sandbox/pull/166))

## 1.10.0

### Minor Changes

- Expose Filesystem api from Sandbox ([#112](https://github.com/vercel/sandbox/pull/112))

### Patch Changes

- Reuse Undici `Agent` across instances ([#143](https://github.com/vercel/sandbox/pull/143))

- Smarter fallback team selection for scope inference: tries `defaultTeamId` first, then the best hobby-plan OWNER team (personal team or most recently updated). Filters fallback candidates by `billing.plan === 'hobby'` to avoid selecting pro/enterprise teams. Skips teams that return 403 and shows a helpful error when no team allows sandbox creation. ([#120](https://github.com/vercel/sandbox/pull/120))

- Add workflow serialization support for the `Snapshot` class via `WORKFLOW_SERIALIZE` / `WORKFLOW_DESERIALIZE`, fixing serialization errors when a `Snapshot` instance is returned from a workflow step. ([#140](https://github.com/vercel/sandbox/pull/140))

## 1.9.3

### Patch Changes

- Handle abort signal and early stream close in runCommand to avoid misleading Zod error ([#135](https://github.com/vercel/sandbox/pull/135))

## 1.9.2

### Patch Changes

- Fix `stdout()`/`stderr()`/`output()` failing on deserialized `Command` instances with "logs() requires an API client" error. ([#130](https://github.com/vercel/sandbox/pull/130))

## 1.9.1

### Patch Changes

- Build and publish both ESM and CJS outputs for the SDK package. ([#84](https://github.com/vercel/sandbox/pull/84))

- Support useworkflow serialization for sandboxes and commands ([#72](https://github.com/vercel/sandbox/pull/72))

- Fix a Size mismatch when encoding binaries during write operations ([#127](https://github.com/vercel/sandbox/pull/127))

- Accept `string` and `Uint8Array` in `writeFiles()` content, not just `Buffer`. ([#128](https://github.com/vercel/sandbox/pull/128))

## 1.9.0

### Minor Changes

- Add support for setting file permissions (mode) in the `writeFiles` API. Files can now include an optional `mode` property to set permissions on the tarball, avoiding the need for a separate `chmod` command. ([#90](https://github.com/vercel/sandbox/pull/90))

  ```ts
  await sandbox.writeFiles([
    {
      path: "/usr/local/bin/myscript",
      content: Buffer.from("#!/bin/bash\necho hello"),
      mode: 0o755,
    },
  ]);
  ```

## 1.8.1

### Patch Changes

- Fix unhandled promise rejection when running a command while the sandbox is stopping ([#82](https://github.com/vercel/sandbox/pull/82))

## 1.8.0

### Minor Changes

- Add support for default environment variables in `Sandbox.create()`. These environment variables are inherited by all commands unless overridden with the `env` option in `runCommand`. ([#70](https://github.com/vercel/sandbox/pull/70))

  ```ts
  const sandbox = await Sandbox.create({
    env: { HELLO: "world" },
  });

  // All commands will have HELLO=world
  await sandbox.runCommand("bash", ["-c", 'echo "Hello $HELLO"']);
  ```

## 1.7.1

### Patch Changes

- Fix 400 errors on interactions (connect, run-command, etc) ([#62](https://github.com/vercel/sandbox/pull/62))

## 1.7.0

### Minor Changes

- Support passing private params in all API calls ([#52](https://github.com/vercel/sandbox/pull/52))

- Add resource usage for stopped sandboxes. ([#54](https://github.com/vercel/sandbox/pull/54))
  Add blocking mode for `stop` function.

- Adds transformers to network policy and support for header injections. ([#53](https://github.com/vercel/sandbox/pull/53))

### Patch Changes

- Update to use `@vercel/oidc@3.2.0` utilities, removing duplicate auth logic and the local `JwtExpiry` class ([#34](https://github.com/vercel/sandbox/pull/34))

## 1.6.0

### Minor Changes

- Add support for custom/infinite snapshots expiration ([#36](https://github.com/vercel/sandbox/pull/36))

## 1.5.0

### Minor Changes

- Use new model for network-policies ([#33](https://github.com/vercel/sandbox/pull/33))

### Patch Changes

- Add network policy getter on Sandbox instance ([#41](https://github.com/vercel/sandbox/pull/41))

- The `downloadFile` method now throws a clear error when src or dst path is missing, instead of failing with a cryptic exception. ([#37](https://github.com/vercel/sandbox/pull/37))

- Add aborted status to sandboxes ([`863637edae310f867c224cbd60958edda51f51a5`](https://github.com/vercel/sandbox/commit/863637edae310f867c224cbd60958edda51f51a5))

## 1.4.1

### Patch Changes

- Add sizeBytes, createdAt and expiresAt getters on the Snapshot class ([#26](https://github.com/vercel/sandbox/pull/26))

## 1.4.0

### Minor Changes

- Add support for network policies ([#22](https://github.com/vercel/sandbox/pull/22))

## 1.3.2

### Patch Changes

- add an env var to make code more testable ([#13](https://github.com/vercel/sandbox/pull/13))
