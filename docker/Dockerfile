# Minimal isolated development container. Add provider credentials at runtime,
# never bake them into this image or commit them.
FROM node:26-bookworm-slim
RUN useradd --create-home --uid 10001 runner \
 && mkdir -p /workspace \
 && chown -R runner:runner /workspace
WORKDIR /workspace
USER runner
CMD ["bash"]
