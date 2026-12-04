---
"@vercel/sandbox": minor
"@vercel/sandbox-mock": minor
---

Add support for long-lived, read-only named drives snapshots.

Ephemeral, read-only snapshots with `drive.snapshot()` are still supported, but are discarded immediately after unmount.
Named snapshots can be preserved for as long as needed and forked back into new writable drives.

```ts
import { Drive } from '@vercel/drives'
import { Sandbox } from '@vercel/sandbox'

const drive = await Drive.getOrCreate({ name: 'cache' })
const snapshot = await drive.snapshot({ name: 'snapshot-name' })

await Sandbox.create({
  mounts: {
    '/data': snapshot
  }
})
```

You can list, delete, or fork drives snapshots into a new writable drive:

```ts
// Create a read-write fork of a read-only snapshot
const newDrive = await snapshot.fork({ name: 'snapshot-fork' })

// Delete a snapshot
await snapshot.delete()
// List all snapshots of a drive
await drive.listSnapshots()
```
