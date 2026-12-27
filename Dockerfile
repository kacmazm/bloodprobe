FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09

ARG BLOOD_VERSION=0.0.23
ARG BLOOD_ARCHIVE_SHA256=22bc7b4896607dfc0d69dab91db54416b94367b81646e77d12054f682866ec9a

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates clang curl git \
    && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL -o /tmp/blood.tar.gz \
        "https://github.com/anomalyco/blood/releases/download/v${BLOOD_VERSION}/blood-${BLOOD_VERSION}-linux-x86_64.tar.gz" \
    && echo "${BLOOD_ARCHIVE_SHA256}  /tmp/blood.tar.gz" | sha256sum -c - \
    && mkdir -p /opt/blood \
    && tar -xzf /tmp/blood.tar.gz -C /opt/blood \
    && rm /tmp/blood.tar.gz

ENV PATH="/opt/blood:${PATH}"
WORKDIR /workspace

CMD ["blood", "--version"]
