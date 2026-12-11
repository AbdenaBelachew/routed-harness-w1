# Isolated runner for Pi + the routed-harness extension. Build context = repo root.
# Credentials are injected at run time only (never baked in, never copied: see .dockerignore).
FROM node:26-bookworm-slim
ENV NODE_ENV=production NPM_CONFIG_UPDATE_NOTIFIER=false PI_OFFLINE=1
WORKDIR /opt/routed-harness
COPY package.json package-lock.json ./
RUN npm ci --include=dev --ignore-scripts && npm cache clean --force
COPY src ./src
COPY policy ./policy
COPY test ./test
COPY scripts ./scripts
COPY harbor ./harbor
# Non-root, no login shell privileges; output dirs are the only writable paths (mounted at run time).
RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin runner \
 && mkdir -p /out/traces /out/runs /home/runner /work && chown -R runner:runner /out /home/runner /work
USER runner
ENV HOME=/home/runner
WORKDIR /work
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "import('/opt/routed-harness/src/index.js').then(m=>process.exit(typeof m.default==='function'?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--test", "/opt/routed-harness/test/"]
