# One image, one process: the web app, /api and /mcp on the same port.
FROM node:26-slim AS base
# Prisma's migration tool needs OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1

# Only what npm reads, so that a code change does not install everything again.
FROM base AS manifests
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/agent/package.json packages/agent/
COPY packages/core/package.json packages/core/
COPY packages/mcp-server/package.json packages/mcp-server/
COPY packages/shared/package.json packages/shared/
COPY packages/core/prisma.config.ts packages/core/
COPY packages/core/prisma packages/core/prisma

FROM manifests AS web
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build:web

FROM manifests AS server
# The API and the workspaces it uses, without Next.js and the test tools. The second line fetches the migration tool now, not at the first start.
RUN npm ci --omit=dev --workspace @twiggy/api --include-workspace-root --no-audit --no-fund \
  && node node_modules/prisma/build/index.js version

FROM server
ENV NODE_ENV=production PORT=8787
COPY . .
COPY --from=web /app/apps/web/out apps/web/out
USER node
EXPOSE 8787
CMD ["node", "scripts/start.ts"]
