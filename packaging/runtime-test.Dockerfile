FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09

ARG ARCHIVE=dist/bloodprobe-v0.1.0-linux-amd64.tar.gz
COPY ${ARCHIVE} /tmp/bloodprobe-release.tar.gz
RUN mkdir -p /opt/bloodprobe \
    && tar -xzf /tmp/bloodprobe-release.tar.gz -C /opt/bloodprobe --strip-components=1 \
    && rm /tmp/bloodprobe-release.tar.gz
WORKDIR /opt/bloodprobe
CMD ["/bin/sh", "-lc", "set -eu; ./bin/bloodprobe --version; ! command -v blood; ! command -v node; ! command -v npm; ! command -v sqlite3; ./bin/bloodprobe --db /tmp/bloodprobe-runtime.sqlite init; ./bin/bloodprobe --db /tmp/bloodprobe-runtime.sqlite project create --id runtime-check --name runtime-check; ./bin/bloodprobe --json project list --db /tmp/bloodprobe-runtime.sqlite"]
