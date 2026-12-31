# @vercel/sandbox-mock

## 5.4.2

### Patch Changes

- Update `tar-stream` to 3.3.0 and `@types/tar-stream` to 3.1.5. ([#531](https://github.com/vercel/sandbox/pull/531))

- Updated dependencies [[`902dfcf9cf31f4968b59100e36ce42c6d8920447`](https://github.com/vercel/sandbox/commit/902dfcf9cf31f4968b59100e36ce42c6d8920447), [`89b884dd887927062db4876b8165564ce9d027e7`](https://github.com/vercel/sandbox/commit/89b884dd887927062db4876b8165564ce9d027e7)]:
  - @vercel/sandbox@5.4.2

## 5.4.1

### Patch Changes

- Updated dependencies [[`de9d24c95552887fae7ddea360801d85c6490f29`](https://github.com/vercel/sandbox/commit/de9d24c95552887fae7ddea360801d85c6490f29), [`03b86f281d2c568f0db78a81b1554445fe3b3593`](https://github.com/vercel/sandbox/commit/03b86f281d2c568f0db78a81b1554445fe3b3593)]:
  - @vercel/sandbox@5.4.1

## 5.4.0

### Minor Changes

- Add experimental `credentials: { github: [...] }` to `Sandbox.create`, so a sandbox can use Git and the GitHub API on your repositories with Vercel managed credentials and no GitHub token inside the sandbox. Each entry lists the allowed `actions` and can specify `repositories` and an `actAs` GitHub account. The SDK exports `SANDBOX_GITHUB_CREDENTIAL_ACTIONS`, the list of supported actions, and `@vercel/sandbox-mock` re-exports it. ([#485](https://github.com/vercel/sandbox/pull/485))

### Patch Changes

- Updated dependencies [[`eee04ebf01a6b75d79d84857b57a5656156ff244`](https://github.com/vercel/sandbox/commit/eee04ebf01a6b75d79d84857b57a5656156ff244), [`26840f6fa2d000fd84145eea67705b9864bbb62e`](https://github.com/vercel/sandbox/commit/26840f6fa2d000fd84145eea67705b9864bbb62e), [`ce2cc84439df857be9921d9610f53634051b606d`](https://github.com/vercel/sandbox/commit/ce2cc84439df857be9921d9610f53634051b606d), [`634b15dd5cc6538889ded07ab046d138ede14a09`](https://github.com/vercel/sandbox/commit/634b15dd5cc6538889ded07ab046d138ede14a09), [`910717fd47d3bd8f013913372ffa58ad4ab071f7`](https://github.com/vercel/sandbox/commit/910717fd47d3bd8f013913372ffa58ad4ab071f7)]:
  - @vercel/sandbox@5.4.0

## 5.3.1

### Patch Changes

- `persistent` no longer accepts `"processes"`. It belongs to a beta that isn't open yet. The mock treats `persistent` as a plain boolean again. ([#563](https://github.com/vercel/sandbox/pull/563))

- Updated dependencies [[`314e0ec109416135f344581b3ad1ec17ab1b17d7`](https://github.com/vercel/sandbox/commit/314e0ec109416135f344581b3ad1ec17ab1b17d7), [`751ba8854fe85f38021f89c01470997c211dbe64`](https://github.com/vercel/sandbox/commit/751ba8854fe85f38021f89c01470997c211dbe64)]:
  - @vercel/sandbox@5.3.1

## 5.3.0

### Patch Changes

- Stream file uploads in `sandbox cp` to reduce memory use and support streamed uploads in the sandbox mock. ([#549](https://github.com/vercel/sandbox/pull/549))

- Updated dependencies [[`04c2f225ba4daaeac70f535baefc253277021044`](https://github.com/vercel/sandbox/commit/04c2f225ba4daaeac70f535baefc253277021044), [`83a53f4a2537b3b8afcda1742b2883a0e24d234e`](https://github.com/vercel/sandbox/commit/83a53f4a2537b3b8afcda1742b2883a0e24d234e), [`c5a61f02715e299a5c742f49050ce35cb560b529`](https://github.com/vercel/sandbox/commit/c5a61f02715e299a5c742f49050ce35cb560b529), [`83a53f4a2537b3b8afcda1742b2883a0e24d234e`](https://github.com/vercel/sandbox/commit/83a53f4a2537b3b8afcda1742b2883a0e24d234e)]:
  - @vercel/sandbox@5.3.0

## 5.2.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [[`39f1053ce21e2fad11d39fbfe1ed15ff5db7168c`](https://github.com/vercel/sandbox/commit/39f1053ce21e2fad11d39fbfe1ed15ff5db7168c), [`31b36ca0179c7d8387fdfb2a0e295c10d19643c8`](https://github.com/vercel/sandbox/commit/31b36ca0179c7d8387fdfb2a0e295c10d19643c8)]:
  - @vercel/sandbox@5.2.0

## 5.1.0

### Patch Changes

- `persistent` also accepts `"processes"`, which makes the sandbox persistent and keeps its running processes across a stop. It is in beta and needs to be enabled for the team. ([#510](https://github.com/vercel/sandbox/pull/510))

- Updated dependencies [[`a6f070c49152e102971784bbf09244cc0b729f8c`](https://github.com/vercel/sandbox/commit/a6f070c49152e102971784bbf09244cc0b729f8c), [`17d9e55969707cd8843052202381deeef551e9c1`](https://github.com/vercel/sandbox/commit/17d9e55969707cd8843052202381deeef551e9c1), [`e95861103334a9181bc8e08cab72629ac53834b6`](https://github.com/vercel/sandbox/commit/e95861103334a9181bc8e08cab72629ac53834b6), [`a6f070c49152e102971784bbf09244cc0b729f8c`](https://github.com/vercel/sandbox/commit/a6f070c49152e102971784bbf09244cc0b729f8c)]:
  - @vercel/sandbox@5.1.0

## 5.0.0

### Patch Changes

- Updated dependencies [[`167463512cf80b578e15d2249ec0c8aabb8242de`](https://github.com/vercel/sandbox/commit/167463512cf80b578e15d2249ec0c8aabb8242de), [`0ae2eb6fc7eb7ccf703243f64f3bcadb87d9cf9f`](https://github.com/vercel/sandbox/commit/0ae2eb6fc7eb7ccf703243f64f3bcadb87d9cf9f), [`77bb22eb1df4397c7a128081f610f3f6bedc2aa7`](https://github.com/vercel/sandbox/commit/77bb22eb1df4397c7a128081f610f3f6bedc2aa7), [`72d0910f9481dc70c3831fc4fe73c8e5f329b3b2`](https://github.com/vercel/sandbox/commit/72d0910f9481dc70c3831fc4fe73c8e5f329b3b2)]:
  - @vercel/sandbox@5.0.0

## 4.1.0

### Minor Changes

- Re-export the `Drive` class from the new standalone `@vercel/drives` package ([#497](https://github.com/vercel/sandbox/pull/497))

### Patch Changes

- Updated dependencies [[`52fcb6b3436ca3adf932eb1c515d62913c112978`](https://github.com/vercel/sandbox/commit/52fcb6b3436ca3adf932eb1c515d62913c112978)]:
  - @vercel/sandbox@4.1.0

## 4.0.0

### Minor Changes

- Add `--network-policy-file <FILE>` (use `-` for stdin) to `create`, `run`, `sh`, `fork`, and `config network-policy`. It takes the whole network policy as JSON in the SDK's `NetworkPolicy` shape, so the CLI can express any rule the SDK can, such as a request header limited to `GET` and `HEAD`. The SDK exports `parseNetworkPolicy`, which validates untrusted input with the same rules as `Sandbox.create`, rejects unknown keys, and never includes values in its errors. `@vercel/sandbox-mock` re-exports both. ([#417](https://github.com/vercel/sandbox/pull/417))

### Patch Changes

- Updated dependencies [[`32c74ee8f049ded8e3260d9c3015a500a2fb0f95`](https://github.com/vercel/sandbox/commit/32c74ee8f049ded8e3260d9c3015a500a2fb0f95), [`0ab5f9d177f5e5ec107e0373f9ae234bb8ecb23b`](https://github.com/vercel/sandbox/commit/0ab5f9d177f5e5ec107e0373f9ae234bb8ecb23b), [`201070d07f19faa89acb9a82015331a3b38db57a`](https://github.com/vercel/sandbox/commit/201070d07f19faa89acb9a82015331a3b38db57a), [`5ebd5ed396f6f61f1e99cc560db2751d174672f4`](https://github.com/vercel/sandbox/commit/5ebd5ed396f6f61f1e99cc560db2751d174672f4), [`3b6e77aba56553da9677cbefcaaf340f3bb6ebe9`](https://github.com/vercel/sandbox/commit/3b6e77aba56553da9677cbefcaaf340f3bb6ebe9), [`584633045bdeda5ea013e8af8e0be3bb935e1d20`](https://github.com/vercel/sandbox/commit/584633045bdeda5ea013e8af8e0be3bb935e1d20)]:
  - @vercel/sandbox@4.0.0

## 3.9.1

### Patch Changes

- Updated dependencies [[`0fd6b326b429167f662b91fd423cdb76a1c0ca76`](https://github.com/vercel/sandbox/commit/0fd6b326b429167f662b91fd423cdb76a1c0ca76)]:
  - @vercel/sandbox@3.9.1

## 3.9.0

### Minor Changes

- Support command stdin: `writeStdin()`, `closeStdin()` and `stdin: Readable`. Writes are buffered, and the command runs once stdin is closed. ([#397](https://github.com/vercel/sandbox/pull/397))

### Patch Changes

- Updated dependencies [[`4495bafcf5269ab00abc8a8c855b5f86e2a57d12`](https://github.com/vercel/sandbox/commit/4495bafcf5269ab00abc8a8c855b5f86e2a57d12), [`4a08262beacd1a30c31edbe3dac85a235716c078`](https://github.com/vercel/sandbox/commit/4a08262beacd1a30c31edbe3dac85a235716c078)]:
  - @vercel/sandbox@3.9.0

## 3.8.0

### Patch Changes

- Updated dependencies [[`20bcce60794e30341aefe4ab60a308fdae93a557`](https://github.com/vercel/sandbox/commit/20bcce60794e30341aefe4ab60a308fdae93a557)]:
  - @vercel/sandbox@3.8.0

## 3.7.0

### Patch Changes

- Updated dependencies [[`515f60b261fd7fa2ae9e5ae58fb8d950e4378089`](https://github.com/vercel/sandbox/commit/515f60b261fd7fa2ae9e5ae58fb8d950e4378089), [`31244aa3280dc3fdca0680933f85971570d73d2d`](https://github.com/vercel/sandbox/commit/31244aa3280dc3fdca0680933f85971570d73d2d)]:
  - @vercel/sandbox@3.7.0

## 3.6.1

### Patch Changes

- Updated dependencies [[`dd2ba29a2c54c8c12573fcb291ed874a6583a7cb`](https://github.com/vercel/sandbox/commit/dd2ba29a2c54c8c12573fcb291ed874a6583a7cb), [`dd2ba29a2c54c8c12573fcb291ed874a6583a7cb`](https://github.com/vercel/sandbox/commit/dd2ba29a2c54c8c12573fcb291ed874a6583a7cb)]:
  - @vercel/sandbox@3.6.1

## 3.6.0

### Minor Changes

- Add a new `Drive.get` method to retrieve an existing drive by name. ([#367](https://github.com/vercel/sandbox/pull/367))

### Patch Changes

- Updated dependencies [[`26a1162ec144138382d173416c635a270b692983`](https://github.com/vercel/sandbox/commit/26a1162ec144138382d173416c635a270b692983), [`bc2f85f6803a7562c4c4902e35833a8bb45dd071`](https://github.com/vercel/sandbox/commit/bc2f85f6803a7562c4c4902e35833a8bb45dd071)]:
  - @vercel/sandbox@3.6.0

## 3.5.1

### Patch Changes

- Updated dependencies [[`d5b845bbe1b21fffa79f77bf0cdccb183605703c`](https://github.com/vercel/sandbox/commit/d5b845bbe1b21fffa79f77bf0cdccb183605703c)]:
  - @vercel/sandbox@3.5.1

## 3.5.0

### Minor Changes

- Add support for attaching sandboxes to Secure Compute networks: ([#329](https://github.com/vercel/sandbox/pull/329))
  - In the CLI, use `sandbox create --network-id ID` with your Secure Compute network id
  - In the SDK, use `Sandbox.create({ networkId: 'ID' })` with your Secure Compute network id

### Patch Changes

- Updated dependencies [[`752436bc32174bb6a37068536b231cf7b2c1cded`](https://github.com/vercel/sandbox/commit/752436bc32174bb6a37068536b231cf7b2c1cded)]:
  - @vercel/sandbox@3.5.0

## 3.4.0

### Patch Changes

- Updated dependencies [[`fdd6912470338b15e303eaf515a78c21b2b19473`](https://github.com/vercel/sandbox/commit/fdd6912470338b15e303eaf515a78c21b2b19473), [`27ad49a0ccc7aa81a96a3b3c2eaf7948140ce708`](https://github.com/vercel/sandbox/commit/27ad49a0ccc7aa81a96a3b3c2eaf7948140ce708), [`4e7ab569a7e6cd905d43a198f2e08a627457a8ea`](https://github.com/vercel/sandbox/commit/4e7ab569a7e6cd905d43a198f2e08a627457a8ea), [`9d0403de39a4e58a2d37bdc1a00ca810e109e57b`](https://github.com/vercel/sandbox/commit/9d0403de39a4e58a2d37bdc1a00ca810e109e57b)]:
  - @vercel/sandbox@3.4.0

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

### Patch Changes

- Updated dependencies [[`6afca1fe55c9058416b622d1108123134bc5ff5e`](https://github.com/vercel/sandbox/commit/6afca1fe55c9058416b622d1108123134bc5ff5e)]:
  - @vercel/sandbox@3.3.0

## 3.2.2

### Patch Changes

- Updated dependencies [[`fa937652e5b9fabf0735a7fc2dceade7f68bbd57`](https://github.com/vercel/sandbox/commit/fa937652e5b9fabf0735a7fc2dceade7f68bbd57)]:
  - @vercel/sandbox@3.2.2

## 3.2.1

### Patch Changes

- Updated dependencies [[`bb190077ca365bab432c98a2f5bb6e8e2621cf10`](https://github.com/vercel/sandbox/commit/bb190077ca365bab432c98a2f5bb6e8e2621cf10)]:
  - @vercel/sandbox@3.2.1

## 3.2.0

### Patch Changes

- Add a `deleteOrphanSnapshots` option when deleting a sandbox. ([#316](https://github.com/vercel/sandbox/pull/316))

  Deleting a persistent sandbox left all of its snapshots alive until they expired. `sandbox.delete({ deleteOrphanSnapshots: true })` in the SDK and `sandbox remove <name> --delete-orphan-snapshots` in the CLI now also delete the snapshots of that sandbox that no other sandbox uses. It defaults to `false`, so the existing behaviour is unchanged.

- Updated dependencies [[`6a9d34f0a2a469fda4818ae81e21c80418d095cd`](https://github.com/vercel/sandbox/commit/6a9d34f0a2a469fda4818ae81e21c80418d095cd)]:
  - @vercel/sandbox@3.2.0

## 3.1.0

### Minor Changes

- Add multi-region support: ([#301](https://github.com/vercel/sandbox/pull/301))

  - New `region` and `failoverRegions` options on sandbox create, fork, and update (SDK), with matching flags on `sandbox create`, `fork`, `run`, `sh`, and the `sandbox config region` / `sandbox config failover-regions` commands (CLI).
  - New `failoverRegions` getter on `Sandbox` and `regions` getter on `Snapshot`.
  - Regions are now shown in `sandbox ls`, `sessions list`, `snapshots list`/`get`, `sandbox config list`, and the create/fork summary.

- `Sandbox.region` and `Sandbox.failoverRegions` no longer return `undefined`: the getters now report the platform defaults (`iad1` and `[]`) when the API omits the fields, so their types are `string` and `string[]`. The new `DEFAULT_SANDBOX_REGION` export makes the default region readable. ([#301](https://github.com/vercel/sandbox/pull/301))

### Patch Changes

- Updated dependencies [[`2997ecc32a77c145289fbbd89ae2dc0214767ae3`](https://github.com/vercel/sandbox/commit/2997ecc32a77c145289fbbd89ae2dc0214767ae3), [`2997ecc32a77c145289fbbd89ae2dc0214767ae3`](https://github.com/vercel/sandbox/commit/2997ecc32a77c145289fbbd89ae2dc0214767ae3), [`2023195eafe3199c2372f7dad8bfaf0878267c52`](https://github.com/vercel/sandbox/commit/2023195eafe3199c2372f7dad8bfaf0878267c52)]:
  - @vercel/sandbox@3.1.0

## 3.0.1

### Patch Changes

- Updated dependencies [[`0d3b1aa410454b20562ea010cd66611a9a477b2d`](https://github.com/vercel/sandbox/commit/0d3b1aa410454b20562ea010cd66611a9a477b2d), [`bd4110aa6231a2e845630cc02e9d69cb02fb28ad`](https://github.com/vercel/sandbox/commit/bd4110aa6231a2e845630cc02e9d69cb02fb28ad), [`2c2c942239fd9ef47bed0b9295389b702ce6c0ff`](https://github.com/vercel/sandbox/commit/2c2c942239fd9ef47bed0b9295389b702ce6c0ff)]:
  - @vercel/sandbox@3.0.1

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

### Patch Changes

- Updated dependencies [[`5c9e2d5f34f20632ed5a1de1288e811b67b95423`](https://github.com/vercel/sandbox/commit/5c9e2d5f34f20632ed5a1de1288e811b67b95423)]:
  - @vercel/sandbox@3.0.0

## 2.9.2

### Patch Changes

- Updated dependencies [[`2bd5c12d0681ef93c530c97d35564d3d625fd0f3`](https://github.com/vercel/sandbox/commit/2bd5c12d0681ef93c530c97d35564d3d625fd0f3)]:
  - @vercel/sandbox@2.9.2

## 2.9.1

### Patch Changes

- Updated dependencies [[`fa487a36f7fa9e33b49ad57e996252b02270afc6`](https://github.com/vercel/sandbox/commit/fa487a36f7fa9e33b49ad57e996252b02270afc6)]:
  - @vercel/sandbox@2.9.1

## 2.9.0

### Patch Changes

- Updated dependencies [[`80974e511e4ba755c70851bc5c8a5c0e9b8e7177`](https://github.com/vercel/sandbox/commit/80974e511e4ba755c70851bc5c8a5c0e9b8e7177)]:
  - @vercel/sandbox@2.9.0

## 2.8.0

### Minor Changes

- Add `@vercel/sandbox-mock`, a drop-in mock for `@vercel/sandbox` backed by `just-bash`. Rather than reimplementing the SDK surface, it runs the real `@vercel/sandbox` classes against an in-memory implementation of the `/v2/sandboxes` HTTP API injected through the SDK's `fetch` seam — so command execution, filesystem, multi-user/group management, snapshots, and forking all exercise the real SDK code. Commands run locally via `just-bash` against an in-memory filesystem, and `command()`/`setupSandbox()` let tests stub the output of commands `just-bash` can't run. ([#245](https://github.com/vercel/sandbox/pull/245))

  As part of this, `Snapshot.get` now forwards a custom `fetch` (via `WithFetchOptions`), matching `Snapshot.list` and `Snapshot.tree`. Previously it always used the global `fetch`, so an injected client — such as the mock — could not intercept the request.

### Patch Changes

- Re-export `SandboxUserAlreadyExistsError` from `@vercel/sandbox-mock` so the mock's public surface matches the real SDK. ([#256](https://github.com/vercel/sandbox/pull/256))

- Updated dependencies [[`96aa20fa031fff84c732c045ab68976034ae3d35`](https://github.com/vercel/sandbox/commit/96aa20fa031fff84c732c045ab68976034ae3d35)]:
  - @vercel/sandbox@2.8.0
