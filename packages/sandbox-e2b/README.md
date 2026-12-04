# @vercel/sandbox-e2b

E2B-compatible API endpoints backed by [Vercel Sandbox](https://vercel.com/docs/vercel-sandbox).

Code written against the [E2B SDKs](https://e2b.dev/docs) (`e2b` for
JavaScript, `e2b` for Python) can run on Vercel Sandbox without changes:
deploy this handler, point the SDK at it, and `Sandbox.create()`,
`sandbox.commands.run()`, `sandbox.files.write()` and friends create and drive
Vercel sandboxes.

The handler serves both halves of the E2B API from one origin:

- the control plane (`E2B_API_URL`): create, list, connect, pause, resume,
  fork, set the timeout of, and kill sandboxes;
- the in-sandbox `envd` API (`E2B_SANDBOX_URL`): run commands, stream their
  output, send stdin and signals, and read, write, list, move and remove
  files.

## Usage

Install the package next to the SDK:

```sh
pnpm add @vercel/sandbox-e2b @vercel/sandbox
```

Mount the handler in any framework that speaks the Fetch API. With Next.js:

```ts
// app/e2b/[...path]/route.ts
import { createE2BHandler } from "@vercel/sandbox-e2b";

const handler = createE2BHandler({
  // At least 32 random characters; keep it stable across deployments.
  secret: process.env.E2B_COMPAT_SECRET!,
  // The key E2B clients send as E2B_API_KEY.
  apiKey: process.env.E2B_COMPAT_API_KEY!,
  basePath: "/e2b",
});

export const maxDuration = 800;
export { handler as GET, handler as POST, handler as PUT, handler as DELETE };
```

Sandboxes are created in the project the handler is deployed to, using its
OIDC token. Elsewhere, set `VERCEL_TOKEN`, `VERCEL_TEAM_ID` and
`VERCEL_PROJECT_ID`.

Then point the E2B SDK at the deployment:

```sh
E2B_API_KEY=<E2B_COMPAT_API_KEY>
E2B_API_URL=https://<your-deployment>/e2b
E2B_SANDBOX_URL=https://<your-deployment>/e2b
```

```ts
import { Sandbox } from "e2b";

const sandbox = await Sandbox.create();
const result = await sandbox.commands.run("echo hello from Vercel Sandbox");
console.log(result.stdout);
await sandbox.kill();
```

### Using your own domain

Instead of `E2B_API_URL` and `E2B_SANDBOX_URL`, you can set `E2B_DOMAIN` to a
domain where `api.<domain>` and `*.<domain>` both route to the handler. The
SDKs then reach sandboxes at `49983-<sandboxId>.<domain>`, and the handler
reads the sandbox ID from the host.

### One Vercel project per API key

To serve several teams or projects from one deployment, pass `authenticate`
instead of `apiKey`. It maps each API key to the Vercel credentials to act
with. `vercelCredentialsFromApiKey` accepts keys of the form
`<teamId>:<projectId>:<token>`:

```ts
import {
  createE2BHandler,
  vercelCredentialsFromApiKey,
} from "@vercel/sandbox-e2b";

const handler = createE2BHandler({
  secret: process.env.E2B_COMPAT_SECRET!,
  authenticate: vercelCredentialsFromApiKey,
});
```

## Options

| Option            | Description                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `secret`          | Encrypts the per-sandbox `envdAccessToken`. Required.                                                      |
| `apiKey`          | API key or keys clients must send. Accepted keys use the handler's own Vercel credentials.                 |
| `authenticate`    | `(apiKey, request) => { credentials? } \| null`, for custom authentication.                                |
| `templates`       | Maps E2B template IDs to Vercel Sandbox images; `null` is the default image. Defaults to `{ base: null }`. |
| `sandboxDefaults` | `region`, `failoverRegions`, `resources`, `networkPolicy` and `ports` applied to every new sandbox.        |
| `basePath`        | Path prefix the handler is mounted under.                                                                  |

## How E2B maps to Vercel Sandbox

| E2B                                                                            | Vercel Sandbox                                                                            |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Sandbox ID                                                                     | Sandbox name                                                                              |
| `template`                                                                     | `image`, through `templates`                                                              |
| `timeoutMs`                                                                    | `timeout`; later timeouts extend it (Vercel timeouts can't be shortened)                  |
| `metadata`                                                                     | `tags` (at most 5)                                                                        |
| `envs`                                                                         | `env`                                                                                     |
| `cpuCount` / `memoryMB`                                                        | `resources.vcpus` (memory is 2 GB per vCPU)                                               |
| `lifecycle.onTimeout: "pause"` / `autoPause`                                   | `persistent: true`                                                                        |
| `pause()` / `connect()` on a paused sandbox                                    | `stop()` with a filesystem snapshot / resume                                              |
| `allowInternetAccess: false`, `network.allowOut` with `denyOut: ["0.0.0.0/0"]` | `networkPolicy` (`deny-all`, or an allow list)                                            |
| `user: "root"`                                                                 | `sudo: true`                                                                              |
| Relative paths                                                                 | Resolved against `/vercel/sandbox`                                                        |
| PIDs                                                                           | Derived from command IDs, with a record under `/tmp/.vercel-e2b/processes` in the sandbox |

## Not supported

These calls fail with a clear error, usually `501` or `unimplemented`:

- PTYs (`sandbox.pty`), `commands.streamInput()`, and resizing.
- Watching directories (`files.watchDir()`).
- Templates, snapshots-as-templates, volumes, MCP, and network updates after
  creation.
- Signed file URLs (`downloadUrl()` / `uploadUrl()`), file metadata, and
  `getHost()` for exposed ports.
- Sandbox metrics and logs return empty results.

Behavior that differs from E2B:

- `commands.connect(pid)` replays the command's output from the start.
- Command output is decoded as UTF-8 by Vercel Sandbox before it is streamed.
- A command stream lasts at most as long as the function serving it
  (`maxDuration`); reconnect with `commands.connect(pid)` for longer commands.
- Sandboxes that time out without `autoPause` are stopped rather than deleted;
  they no longer appear in E2B listings.
