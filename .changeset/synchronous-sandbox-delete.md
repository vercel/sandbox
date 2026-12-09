---
"@vercel/sandbox": patch
---

`sandbox.delete()` now waits for the current session to stop and release its attached drives, matching `sandbox.stop()`. A drive can be mounted on a new sandbox as soon as `delete()` resolves, instead of failing with `409 drive_attached`. Deleting a running sandbox takes longer as a result.
