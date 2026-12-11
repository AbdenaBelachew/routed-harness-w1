FROM ubuntu:24.04

# Pi is installed by Harbor via nvm: it needs curl, certificates and a shell toolchain.
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates git && rm -rf /var/lib/apt/lists/*

WORKDIR /app
