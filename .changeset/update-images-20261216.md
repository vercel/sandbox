---
"sandbox-image-ubuntu": patch
"sandbox-image-node": patch
"sandbox-image-python": patch
"sandbox-image-universal": patch
"sandbox-image-dax": patch
"sandbox-image-al-base": patch
"sandbox-image-al-node": patch
"sandbox-image-al-python": patch
---

Refresh the Ubuntu snapshot to 20261216T060000Z for security fixes, update uv, Claude Code, and Codex, and refresh the dated Amazon Linux image digest. Keep the existing Python source pins because both newer maintenance releases failed the archive CLI security check.
