# syntax=docker/dockerfile:1

# ---- Base ----
FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true
RUN corepack enable
WORKDIR /app

# ---- Build: instala todo, genera Prisma, compila y deja solo dependencias de producción ----
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY . .
RUN pnpm exec prisma generate && pnpm exec nest build
RUN pnpm prune --prod

# ---- Runtime ----
FROM node:24-alpine AS runtime
ENV NODE_ENV=production \
    PORT=4000 \
    STORAGE_ROOT=/data/storage
WORKDIR /app

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/prisma.config.ts /app/package.json ./

RUN mkdir -p /data/storage && chown node:node /data/storage
USER node

EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/health/live >/dev/null || exit 1

# Migraciones: docker compose run --rm api node_modules/.bin/prisma migrate deploy
CMD ["node", "dist/main.js"]
