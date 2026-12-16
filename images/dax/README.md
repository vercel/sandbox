# dax

`vercel-labs/sandbox/dax:latest`

This image extends [universal](../universal) with C and C++ build tools and
`setuptools` for cold-start repo builds with native dependencies, such as
ComputeSDK's Dax workload. The name comes from
[Dax's OpenCode provider benchmark](https://x.com/thdxr/status/2077987028344484167)
([provider-benchmark.sh](https://raw.githubusercontent.com/anomalyco/opencode/provider-benchmark/script/provider-benchmark.sh)).

`universal` leaves out compilers to keep the default image and its snapshots
smaller. Use `dax` to compile native Node.js addons (`node-gyp`) or build Python
packages from source without installing build tools on every run.

Runs as the default `ubuntu` user (uid 1000) with passwordless sudo.

## Packages

Everything in [universal](../universal), plus:

- `build-essential` (`gcc`, `g++`, `make`, `libc6-dev`, and `dpkg-dev`)
- `python3-setuptools`
