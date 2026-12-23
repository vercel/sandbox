variable "REGISTRY" {
  default = "vcr.vercel.com/vercel/sandbox"
}

variable "LABS_REGISTRY" {
  default = "vcr.vercel.com/vercel-labs/sandbox"
}

variable "TAG_SUFFIX" {
  default = ""
}

variable "PUSH" {
  default = false
}

variable "PUSH_BY_DIGEST" {
  default = false
}

variable "UBUNTU_IMAGE" {
  default = "ubuntu:resolute-20261123@sha256:a8417def3fc37c2d8cf513fe69ef871d415a45a27847779fae461c5047710edd"
}

variable "UBUNTU_SNAPSHOT" {
  default = "20261222T060000Z"
}

variable "ARCH_IMAGE" {
  default = "archlinux:base-20261220.0.641360@sha256:ff915a70e9b20e35d4bd0b596df4d5955ad252c3df03b9fcc8f71890ea5ae334"
}

variable "AMAZONLINUX_IMAGE" {
  default = "amazonlinux:2023.12.20261217.0@sha256:420626b3a88df1e5f87b9edb925aabe5ba35d1637b7ada340221f84895b61586"
}

variable "BUN_IMAGE" {
  default = "oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18"
}

variable "NODE_VERSIONS" {
  type = map(string)
  default = {
    "22" = "22.24.0"
    "24" = "24.24.0"
    "26" = "26.15.1"
  }
}

# Each sha256 is the XZ source checksum from the release's page on python.org.
variable "PYTHON_VERSIONS" {
  type = map(object({ version = string, sha256 = string }))
  default = {
    "3.14" = {
      version = "3.14.11"
      sha256  = "700b6544c39dab58dcde2d9358e77a3408995aa1bf9fa6eb51105432fe4e6335"
    }
    "3.15" = {
      version = "3.15.3"
      sha256  = "56662f9aa410e0477977b21dcda5f81884e5e0083c915e7259d2f4ccde4fb1a8"
    }
  }
}

variable "PNPM_VERSION" {
  default = "11.29.1"
}

variable "AL_PNPM_VERSION" {
  default = "10.34.10"
}

variable "UV_VERSION" {
  default = "0.14.0"
}

variable "PIP_VERSION" {
  default = "26.3.1"
}

variable "SETUPTOOLS_VERSION" {
  default = "84.2.1"
}

variable "WHEEL_VERSION" {
  default = "0.48.0"
}

variable "PACKAGING_VERSION" {
  default = "26.4"
}

variable "AL_GIT_VERSION" {
  default = "2.98.0"
}

variable "GH_VERSION" {
  default = "2.108.0"
}

variable "CLAUDE_CODE_VERSION" {
  default = "2.1.355"
}

variable "CODEX_VERSION" {
  default = "0.179.0"
}

variable "OPENCODE_VERSION" {
  default = "1.19.6"
}

variable "PI_VERSION" {
  default = "1.11.0"
}

variable "THRONG_VERSION" {
  default = "0.5.20"
}

variable "FX_VERSION" {
  default = "0.0.21"
}

variable "VERCEL_CLI_VERSION" {
  default = "69.7.0"
}

variable "YAY_BIN_COMMIT" {
  default = "2bd1c4211dc3d130721ebdd939e1f69ca921a045"
}

group "default" {
  targets = ["runtimes", "vmi", "labs"]
}

group "runtimes" {
  targets = ["al-node", "al-python"]
}

group "vmi" {
  targets = ["ubuntu", "node", "python", "universal", "arch"]
}

group "labs" {
  targets = ["dax"]
}

target "_common" {
  platforms = ["linux/amd64", "linux/arm64"]
  attest = [
    "type=provenance,disabled=true",
    "type=sbom,disabled=true"
  ]
  output = [
    "type=image,push=${PUSH},push-by-digest=${PUSH_BY_DIGEST},name-canonical=${PUSH_BY_DIGEST},oci-mediatypes=true,compression=zstd,compression-level=3,force-compression=true"
  ]
}

target "ubuntu" {
  inherits = ["_common"]
  context  = "ubuntu"
  tags     = ["${REGISTRY}/ubuntu:latest${TAG_SUFFIX}"]

  args = {
    UBUNTU_IMAGE    = UBUNTU_IMAGE
    UBUNTU_SNAPSHOT = UBUNTU_SNAPSHOT
  }
}

target "node" {
  matrix = {
    node = [for major, version in NODE_VERSIONS : { major = major, version = version }]
  }

  name     = "node-${node.major}"
  inherits = ["_common"]
  context  = "node"
  tags = [
    "${REGISTRY}/node:${node.major}${TAG_SUFFIX}",
    "${REGISTRY}/node:${node.version}${TAG_SUFFIX}",
  ]

  contexts = {
    base = "target:ubuntu"
  }

  args = {
    NODE_VERSION    = node.version
    PNPM_VERSION    = PNPM_VERSION
    UBUNTU_SNAPSHOT = UBUNTU_SNAPSHOT
  }
}

target "python" {
  matrix = {
    python = [for minor, release in PYTHON_VERSIONS : merge(release, { minor = minor })]
  }

  name     = "python-${replace(python.minor, ".", "")}"
  inherits = ["_common"]
  context  = "python"
  tags     = ["${REGISTRY}/python:${python.minor}${TAG_SUFFIX}"]

  contexts = {
    base = "target:ubuntu"
  }

  args = {
    PACKAGING_VERSION  = PACKAGING_VERSION
    PIP_VERSION        = PIP_VERSION
    PYTHON_SHA256      = python.sha256
    PYTHON_VERSION     = python.version
    SETUPTOOLS_VERSION = SETUPTOOLS_VERSION
    UBUNTU_SNAPSHOT    = UBUNTU_SNAPSHOT
    UV_VERSION         = UV_VERSION
    WHEEL_VERSION      = WHEEL_VERSION
  }
}

target "universal" {
  inherits = ["_common"]
  context  = "universal"
  tags     = ["${REGISTRY}/universal:latest${TAG_SUFFIX}"]

  contexts = {
    base = "target:ubuntu"
    bun  = "docker-image://${BUN_IMAGE}"
  }

  args = {
    CLAUDE_CODE_VERSION = CLAUDE_CODE_VERSION
    CODEX_VERSION       = CODEX_VERSION
    FX_VERSION          = FX_VERSION
    GH_VERSION          = GH_VERSION
    NODE_VERSION        = NODE_VERSIONS["24"]
    OPENCODE_VERSION    = OPENCODE_VERSION
    PI_VERSION          = PI_VERSION
    THRONG_VERSION      = THRONG_VERSION
    PNPM_VERSION        = PNPM_VERSION
    PYTHON_VERSION      = "3.14"
    UBUNTU_SNAPSHOT     = UBUNTU_SNAPSHOT
    UV_VERSION          = UV_VERSION
    VERCEL_CLI_VERSION  = VERCEL_CLI_VERSION
  }
}

target "dax" {
  inherits = ["_common"]
  context  = "dax"
  tags     = ["${LABS_REGISTRY}/dax:latest${TAG_SUFFIX}"]

  contexts = {
    base = "target:universal"
  }

  args = {
    UBUNTU_SNAPSHOT = UBUNTU_SNAPSHOT
  }
}

target "arch" {
  inherits  = ["_common"]
  context   = "arch"
  platforms = ["linux/amd64"]
  tags      = ["${REGISTRY}/arch:latest${TAG_SUFFIX}"]

  args = {
    ARCH_IMAGE     = ARCH_IMAGE
    YAY_BIN_COMMIT = YAY_BIN_COMMIT
  }
}

target "al-builder-base" {
  inherits   = ["_common"]
  context    = "al-base"
  dockerfile = "Dockerfile"
  platforms  = ["linux/amd64"]
  target     = "builder-base"

  args = {
    AMAZONLINUX_IMAGE = AMAZONLINUX_IMAGE
  }
}

target "al-base" {
  inherits   = ["_common"]
  context    = "al-base"
  dockerfile = "Dockerfile"
  platforms  = ["linux/amd64"]
  target     = "sandbox-base"

  contexts = {
    src = "al-base"
  }

  args = {
    AMAZONLINUX_IMAGE = AMAZONLINUX_IMAGE
    GIT_VERSION       = AL_GIT_VERSION
  }
}

target "al-node" {
  matrix = {
    node = [for major, version in NODE_VERSIONS : { major = major, version = version }]
  }

  name       = "al-node-${node.major}"
  inherits   = ["_common"]
  context    = "al-node"
  dockerfile = "Dockerfile"
  platforms  = ["linux/amd64"]
  tags = [
    "${REGISTRY}/node:al-${node.major}${TAG_SUFFIX}",
    "${REGISTRY}/node:al-${node.version}${TAG_SUFFIX}",
  ]

  contexts = {
    sandbox-base = "target:al-base"
  }

  args = {
    NODE_ARCH    = "x64"
    NODE_MAJOR   = node.major
    NODE_VERSION = node.version
    PNPM_VERSION = AL_PNPM_VERSION
  }
}

target "al-python" {
  inherits   = ["_common"]
  context    = "al-python"
  dockerfile = "Dockerfile"
  platforms  = ["linux/amd64"]
  tags       = ["${REGISTRY}/python:al-3.13.1${TAG_SUFFIX}"]

  contexts = {
    builder-base = "target:al-builder-base"
    sandbox-base = "target:al-base"
  }

  args = {
    PIP_VERSION    = PIP_VERSION
    PYTHON_VERSION = "3.13.1"
    UV_VERSION     = UV_VERSION
  }
}
