---
"@vercel/sandbox": patch
---

Stop upload compression when the caller cancels and preserve the original cancellation error. Close discarded responses before retrying buffered uploads.
