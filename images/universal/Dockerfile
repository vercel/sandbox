FROM base AS node
USER root
ENV HOME=/root

ARG DEBIAN_FRONTEND=noninteractive
ARG UBUNTU_SNAPSHOT
RUN apt-get update --snapshot "${UBUNTU_SNAPSHOT}" -o Acquire::Retries=10 && \
    apt-get install -y --no-install-recommends --snapshot "${UBUNTU_SNAPSHOT}" -o Acquire::Retries=10 curl libarchive-tools && \
    rm -rf /var/lib/apt/lists/*

ARG NODE_VERSION
ARG TARGETARCH
RUN case "${TARGETARCH}" in amd64) node_arch=x64 ;; *) node_arch="${TARGETARCH}" ;; esac && \
    mkdir -p /opt/node && \
    curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${node_arch}.tar.xz" \
      | bsdtar -xJ --strip-components=1 -C /opt/node && \
    rm -f /opt/node/CHANGELOG.md /opt/node/LICENSE /opt/node/README.md

FROM base
USER root
ENV HOME=/root

ARG DEBIAN_FRONTEND=noninteractive
ARG UBUNTU_SNAPSHOT
ARG PYTHON_VERSION=3.14
ARG GH_VERSION
ARG UV_VERSION
ARG TARGETARCH

RUN apt-get update --snapshot "${UBUNTU_SNAPSHOT}" -o Acquire::Retries=10 && \
    apt-get install -y --no-install-recommends --snapshot "${UBUNTU_SNAPSHOT}" -o Acquire::Retries=10 curl && \
    cd /tmp && \
    curl -fsSLO "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_linux_${TARGETARCH}.deb" && \
    curl -fsSLO "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_checksums.txt" && \
    awk -v f="gh_${GH_VERSION}_linux_${TARGETARCH}.deb" '$2 == f' "gh_${GH_VERSION}_checksums.txt" | sha256sum -c && \
    apt-get install -y --no-install-recommends --snapshot "${UBUNTU_SNAPSHOT}" -o Acquire::Retries=10 \
      "/tmp/gh_${GH_VERSION}_linux_${TARGETARCH}.deb" \
      bzip2 \
      dnsutils \
      file \
      fzf \
      git \
      git-lfs \
      gnupg \
      iproute2 \
      iputils-ping \
      jq \
      less \
      libatomic1 \
      lsof \
      nano \
      netcat-openbsd \
      openssl \
      procps \
      python-is-python3 \
      "python${PYTHON_VERSION}" \
      "python${PYTHON_VERSION}-venv" \
      python3-pip \
      ripgrep \
      rsync \
      sqlite3 \
      sudo \
      tmux \
      tree \
      unzip \
      vim \
      wget \
      xz-utils \
      zip && \
    rm -f "/tmp/gh_${GH_VERSION}_linux_${TARGETARCH}.deb" "/tmp/gh_${GH_VERSION}_checksums.txt" && \
    rm -f /usr/lib/python3*/EXTERNALLY-MANAGED && \
    rm -rf /var/lib/apt/lists/* && \
    pip install "uv==${UV_VERSION}" && \
    rm -rf /root/.cache/pip && \
    git lfs install --system

COPY --from=node /opt/node /usr/local

ARG PNPM_VERSION
RUN npm install -g "pnpm@${PNPM_VERSION}" && \
    npm cache clean --force

COPY --from=bun /usr/local/bin/bun /usr/local/bin/
RUN ln -s bun /usr/local/bin/bunx

# Coding agents and the Vercel CLI.
ARG CLAUDE_CODE_VERSION
ARG CODEX_VERSION
ARG OPENCODE_VERSION
ARG PI_VERSION
ARG VERCEL_CLI_VERSION
RUN npm install -g \
      "opencode-ai@${OPENCODE_VERSION}" \
      "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
      "@openai/codex@${CODEX_VERSION}" \
      "vercel@${VERCEL_CLI_VERSION}" && \
    npm install -g --ignore-scripts "@earendil-works/pi-coding-agent@${PI_VERSION}" && \
    npm cache clean --force

RUN chown -R ubuntu:ubuntu /vercel

ENV HOME=/vercel
USER ubuntu
WORKDIR /vercel

RUN mkdir -p ~/.global/npm ~/.global/pnpm && \
    npm config set prefix ~/.global/npm && \
    pnpm config set global-dir ~/.global/pnpm && \
    pnpm config set global-bin-dir ~/.global/pnpm/bin

ENV PATH="/vercel/.local/bin:/vercel/.global/pnpm/bin:/vercel/.global/npm/bin:${PATH}"

# fx (https://github.com/vercel-labs/fx). Installed into ~/.local/bin, like the
# upstream installer, so `fx upgrade` works without sudo.
ARG FX_VERSION
RUN mkdir -p ~/.local/bin && \
    cd /tmp && \
    fx_archive="fx-linux-$(uname -m).tar.gz" && \
    curl -fsSLO "https://github.com/vercel-labs/fx/releases/download/v${FX_VERSION}/${fx_archive}" && \
    curl -fsSLO "https://github.com/vercel-labs/fx/releases/download/v${FX_VERSION}/${fx_archive}.sha256" && \
    sha256sum -c "${fx_archive}.sha256" && \
    tar -xzf "${fx_archive}" -C ~/.local/bin fx && \
    rm "${fx_archive}" "${fx_archive}.sha256"

# Throng publishes a musl archive per Linux architecture. Extract only the
# interactive CLI and its license, leaving the economy binary out of the image.
ARG THRONG_VERSION
RUN case "${TARGETARCH}" in \
      amd64) arch=x86_64; digest=49760e03c7af2337dc33501c04de1205dd113e1378194d31b13203f9c2d3ca09 ;; \
      arm64) arch=aarch64; digest=d483eb4f53768d85ae6cd11255a2cbda1b4a4958dc7b8d446aedc598d1fc2524 ;; \
      *) exit 1 ;; \
    esac && \
    name="throng-${arch}-unknown-linux-musl" && \
    tmp=$(mktemp -d) && \
    curl -fsSL "https://github.com/Mattbusel/throng/releases/download/v${THRONG_VERSION}/${name}.tar.gz" -o "$tmp/cli.tar.gz" && \
    echo "$digest  $tmp/cli.tar.gz" | sha256sum -c - && \
    tar -xzf "$tmp/cli.tar.gz" -C "$tmp" "$name/throng" "$name/LICENSE" && \
    install -Dm755 "$tmp/$name/throng" ~/.local/bin/throng && \
    install -Dm644 "$tmp/$name/LICENSE" ~/.local/share/licenses/throng/LICENSE && \
    rm -rf "$tmp"

RUN node --version && \
    bun --version && \
    python --version | grep -F "Python ${PYTHON_VERSION}." && \
    pip --version && \
    uv --version && \
    git --version && \
    gh --version && \
    sudo whoami && \
    opencode --version && \
    claude --version && \
    codex --version && \
    pi --version && \
    fx --version && \
    throng --version && \
    vercel --version
