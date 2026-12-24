FROM node:26-alpine AS base
RUN npm install --global pnpm@11.5.1 && npm cache clean --force
WORKDIR /app

# Build the web front end.
FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @app/web build

# The runtime image. Node runs the TypeScript server files directly.
FROM base AS runtime
ENV NODE_ENV=production
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY packages/shared/package.json packages/shared/
# The files in node_modules are hard links, so they stay when the store goes.
RUN pnpm install --frozen-lockfile --prod --filter @app/server... --store-dir /tmp/pnpm-store \
    && rm -rf /tmp/pnpm-store /root/.cache /root/.npm
COPY packages/shared packages/shared
COPY apps/server apps/server
COPY --from=build /app/apps/web/dist apps/web/dist
RUN mkdir -p /data/media && chown node:node /data/media
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:3000/api/trpc/health || exit 1
CMD ["node", "apps/server/src/index.ts"]
