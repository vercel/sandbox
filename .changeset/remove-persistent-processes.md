---
"@vercel/sandbox": patch
"@vercel/sandbox-mock": patch
---

`persistent` no longer accepts `"processes"`. It belongs to a beta that isn't open yet. The mock treats `persistent` as a plain boolean again.
