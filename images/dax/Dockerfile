FROM base
USER root
ENV HOME=/root

ARG DEBIAN_FRONTEND=noninteractive
ARG UBUNTU_SNAPSHOT
RUN apt-get update --snapshot "${UBUNTU_SNAPSHOT}" -o Acquire::Retries=10 && \
    apt-get install -y --no-install-recommends --snapshot "${UBUNTU_SNAPSHOT}" -o Acquire::Retries=10 \
      build-essential \
      python3-setuptools && \
    rm -f /var/lib/apt/lists/snapshot.ubuntu.com_*

ENV HOME=/vercel
USER ubuntu
WORKDIR /vercel

RUN gcc --version && \
    g++ --version && \
    make --version && \
    python3 -c "import setuptools"
