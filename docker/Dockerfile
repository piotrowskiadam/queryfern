# syntax=docker/dockerfile:1
# Queryfern Agency — multi-stage production image.
# Build (from repository root): docker build -f docker/Dockerfile -t queryfern-agency .
# Release image: ghcr.io/piotrowskiadam/queryfern-agency:<version>

ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
COPY shared ./shared
COPY server ./server
COPY scripts/build-agency-server.mjs ./scripts/build-agency-server.mjs

RUN npm run build:agency && npm run agency:build-server

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ARG QUERYFERN_VERSION=dev

ENV NODE_ENV=production \
    PORT=3000 \
    QUERYFERN_HOST=0.0.0.0 \
    QUERYFERN_DATA_DIR=/var/lib/queryfern \
    QUERYFERN_STATIC_DIR=/app/dist-agency \
    QUERYFERN_EDITION=agency \
    QUERYFERN_APP_VERSION=${QUERYFERN_VERSION}

WORKDIR /app

# Only runtime dependencies are installed; the server/CLI are pre-bundled by esbuild.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist-agency ./dist-agency
COPY --from=build /app/dist-server ./dist-server

RUN mkdir -p /var/lib/queryfern && chown -R node:node /var/lib/queryfern /app

USER node
EXPOSE 3000
VOLUME ["/var/lib/queryfern"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist-server/agency.mjs"]
