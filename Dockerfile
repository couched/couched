# Node and pnpm live here, never on the host. Three images from one file:
#   dev          what `docker compose up` runs: your source, mounted, reloading as you edit
#   build        makes the server and leaves out what only development needs
#   packages     what the server needs to run
#   production   just those two, on an image with nothing else in it: no shell,
#                no package manager, run as a user who can't write to it
#                (compose.production.yaml)
FROM node:26-bookworm@sha256:46b1474ea201f33d5e7e48161021d9951de265d886ec0e638ebfb430ac3e84be AS base
# node-pty (a framework dependency) builds from source.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV PATH=$PNPM_HOME:$PATH \
    npm_config_store_dir=/pnpm/store
RUN corepack enable && corepack prepare pnpm@10.29.1 --activate \
  && mkdir -p /pnpm/store /app/node_modules \
  && chown -R node:node /pnpm /app
USER node
WORKDIR /app

FROM base AS dev

FROM base AS build
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --chown=node:node patches ./patches
RUN --mount=type=cache,id=couched-pnpm,target=/pnpm/store,uid=1000,gid=1000 pnpm install --frozen-lockfile
COPY --chown=node:node . .
RUN pnpm build

FROM base AS packages
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --chown=node:node patches ./patches
# Left out: Claude Code, which only runs on your own subscription and so never
# serves other people; the TypeScript compiler, which a translation library
# offers to use and the server never does; the file tracer, which only the
# build uses; and builds of the search model's runtime for browsers, graphics
# cards and other systems.
RUN --mount=type=cache,id=couched-pnpm,target=/pnpm/store,uid=1000,gid=1000 pnpm install --frozen-lockfile --prod
WORKDIR /app/node_modules/.pnpm
RUN rm -rf @anthropic-ai+claude-code* typescript@* @typescript+* nf3@* \
    onnxruntime-web@*/node_modules/onnxruntime-web/dist webgpu@*/node_modules/webgpu/dist \
  && find onnxruntime-node@*/node_modules/onnxruntime-node/bin \( -path '*/darwin' -o -path '*/win32' -o -name '*cuda*' -o -name '*tensorrt*' \) -prune -exec rm -rf {} + \
  && find /app/node_modules -xtype l -delete \
  && mkdir -p /app/data

# Node and the libraries it needs, nothing more. Its user, 65532, owns nothing
# but /app/data.
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe AS production
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4280
WORKDIR /app
# Downloaded once: the public sources and the small model that searches them.
COPY --from=packages --chown=65532:65532 /app/data ./data
COPY --from=packages /app/node_modules ./node_modules
COPY --from=build /app/.output ./.output
# The migrations and the knowledge base are built from source.
COPY --from=build /app/package.json /app/tsconfig.json ./
COPY --from=build /app/server ./server
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/knowledge ./knowledge
EXPOSE 4280
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=12 \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:4280/_agent-native/ping').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# The image runs node itself: a command is what node is given.
CMD [".output/server/index.mjs"]
