# dax

`vercel-labs/sandbox/dax:latest`

This image builds on [universal](../universal) and adds a C and C++ toolchain
with `setuptools`. Native Node.js and Python extensions compile without
installing system packages first.

Runs as the default `ubuntu` user (uid 1000) with passwordless sudo.

## Packages

Includes all runtimes, agents, and utilities from [universal](../universal), plus:

- `build-essential` (`gcc`, `g++`, `make`, `libc6-dev`, and `dpkg-dev`)
- `python3-setuptools`
