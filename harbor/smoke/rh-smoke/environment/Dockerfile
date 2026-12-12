# Prebuilt Pi environment for the Harbor smoke task.
#
# Why: Harbor's stock Pi install (curl nvm install.sh from GitHub in every trial, then `nvm install 22`) failed with a
# GitHub TLS/clone error. With agent option `skip_install: true` Harbor uses the Pi already in this image instead.
#
# Base = the project's own image, built from the CURRENT repo source (`npm run docker:build` or
# `docker compose --env-file .env -f docker/compose.yaml build`). It already contains Node (node:26-bookworm-slim),
# Pi 1.8.0 installed from package-lock.json, and the Routed Harness extension + policies in /opt/routed-harness.
# The harness code is additionally bind-mounted read-only by the job config, so the mounted copy is always the live source.
# Nothing here downloads from GitHub, and no .env / secrets are present in the image (excluded by .dockerignore).
FROM routed-harness:0.2.0

USER root
# The base image sets HOME=/home/runner for its non-root user; Harbor runs the agent as root, so use root's home.
ENV HOME=/root

# `pi` on PATH for every shell (the adapter runs plain `pi ...`).
RUN ln -s /opt/routed-harness/node_modules/.bin/pi /usr/local/bin/pi

# Harbor's Pi adapter hard-codes `. ~/.nvm/nvm.sh` before every `pi` call (get_version_command and run in pi.py).
# nvm is intentionally absent (Node and Pi are already on PATH), so provide an inert file for that line to source.
RUN mkdir -p /root/.nvm && printf '# shim: Node and Pi are preinstalled on PATH; nvm is intentionally absent.\n' > /root/.nvm/nvm.sh

# Harbor tasks run as root in /app; the smoke task must end with only /app/hello.txt in it.
WORKDIR /app
