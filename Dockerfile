FROM node:20-bullseye-slim AS base
RUN corepack enable
RUN corepack prepare pnpm@10.10.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml turbo.json tsconfig.base.json tsconfig.json ./
COPY pnpm-lock.yaml ./
RUN pnpm config set strict-ssl false
COPY apps ./apps
COPY services ./services
COPY packages ./packages
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

FROM base AS builder
COPY --from=deps /app /app
ARG TARGET
RUN pnpm db:generate && pnpm --filter ${TARGET} build

FROM node:20-bullseye-slim AS runner
RUN addgroup --system app && adduser --system --ingroup app app
RUN apt-get update && apt-get install -y --no-install-recommends wget ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app
COPY --from=builder --chown=app:app /app /app
USER app
ARG TARGET
ENV TARGET=${TARGET}
CMD ["sh", "-c", "pnpm --filter ${TARGET} start"]
