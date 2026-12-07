FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm install --frozen-lockfile=false

FROM deps AS build
RUN pnpm build --filter=@auditsdk/schema --filter=@auditsdk/streaming --filter=@auditsdk/storage --filter=@auditsdk/sdk --filter=@auditsdk/api --filter=@auditsdk/worker
RUN pnpm --filter=@auditsdk/dashboard build

FROM base AS api
COPY --from=deps /app /app
COPY --from=build /app/packages /app/packages
COPY --from=build /app/apps/api /app/apps/api
WORKDIR /app/apps/api
EXPOSE 3001
CMD ["node", "dist/main.js"]

FROM base AS worker
COPY --from=deps /app /app
COPY --from=build /app/packages /app/packages
COPY --from=build /app/apps/worker /app/apps/worker
WORKDIR /app/apps/worker
CMD ["node", "dist/main.js"]

FROM base AS dashboard
COPY --from=deps /app /app
COPY --from=build /app/apps/dashboard /app/apps/dashboard
WORKDIR /app/apps/dashboard
EXPOSE 3000
CMD ["pnpm", "start"]
