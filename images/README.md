# Vercel Managed Images

Dockerfiles for Vercel Managed Images published to Vercel Container Registry (VCR) under
`vercel/sandbox/*`.

| Image                                            | Base                    | Contents                                                  | Platforms                    |
| ------------------------------------------------ | ----------------------- | --------------------------------------------------------- | ---------------------------- |
| [`vercel/sandbox/universal:latest`](./universal) | `vercel/sandbox/ubuntu` | Node.js LTS (24), Python (3.14), coding agents, utilities | `linux/amd64`, `linux/arm64` |
| [`vercel/sandbox/node:22\|24\|26`](./node)       | `vercel/sandbox/ubuntu` | Node.js (major pinned), pnpm, curl                        | `linux/amd64`, `linux/arm64` |
| [`vercel/sandbox/python:3.14\|3.15`](./python)   | `vercel/sandbox/ubuntu` | Python (source build), pip, venv, uv, curl                | `linux/amd64`, `linux/arm64` |
| [`vercel/sandbox/arch:latest`](./arch)           | `archlinux:latest`      | Arch Linux, yay (AUR), base-devel, git                    | `linux/amd64`                |
| [`vercel/sandbox/ubuntu:latest`](./ubuntu)       | `ubuntu:26.04`          | Ubuntu + sudo                                             | `linux/amd64`, `linux/arm64` |
| [`vercel/sandbox/node:al-22\|24\|26`](./al-node) | `al-base`               | Node.js (major pinned), pnpm                              | `linux/amd64`                |
| [`vercel/sandbox/python:al-3.13.1`](./al-python) | `al-base`               | Python 3.13.1, pip, venv, uv                              | `linux/amd64`                |

## Labs images

| Image                                     | Base                       | Contents                                           | Platforms                    |
| ----------------------------------------- | -------------------------- | -------------------------------------------------- | ---------------------------- |
| [`vercel-labs/sandbox/dax:latest`](./dax) | `vercel/sandbox/universal` | C/C++ build toolchain (gcc, g++, make), setuptools | `linux/amd64`, `linux/arm64` |

## Pinned versions

Image inputs are pinned in [`docker-bake.hcl`](./docker-bake.hcl). To change what an image
contains, change the value there.

| Input                                                          | Pinned by                                                                          |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Base images (`ubuntu`, `archlinux`, `amazonlinux`, `oven/bun`) | Versioned tag and digest                                                           |
| Tools (pnpm, uv, gh, vercel, coding agents, Node.js, fx)       | Exact version                                                                      |
| `yay`                                                          | `YAY_BIN_COMMIT`, a commit of the `yay-bin` AUR package                            |
| Ubuntu packages                                                | `UBUNTU_SNAPSHOT`, a [snapshot.ubuntu.com](https://snapshot.ubuntu.com/) timestamp |
| Packages pacman installs on Arch                               | Not pinned: Arch is a rolling release, so `pacman -Syu` installs current versions  |
| Amazon Linux packages                                          | The `amazonlinux` base image, whose release version locks its package versions     |

The snapshot controls only what's preinstalled in the images. Inside a sandbox, `apt install` gets
current packages from Ubuntu.

## Building locally

```sh
cd images

# Build all images
docker buildx bake

# Build a single image
docker buildx bake node-24
docker buildx bake universal
docker buildx bake dax
docker buildx bake python
docker buildx bake python-315
```
