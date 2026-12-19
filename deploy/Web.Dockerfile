# Export only the Expo browser app. No database or provider credentials enter this build.
FROM node:22-bookworm-slim AS web
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=1 EXPO_NO_TELEMETRY=1
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/contracts ./packages/contracts
COPY apps/mobile ./apps/mobile
RUN --mount=type=cache,id=outrn-cloud-pnpm,target=/pnpm/store \
    pnpm --filter outrn --filter @outrn/mobile... install --store-dir /pnpm/store --frozen-lockfile
ENV EXPO_PUBLIC_API_URL=https://api.getoutrn.com EXPO_PUBLIC_DEMO_MODE=false EXPO_OFFLINE=1
RUN pnpm --filter @outrn/mobile export:web

FROM caddy:2-alpine
COPY --from=web /app/apps/mobile/dist /srv/outrn
COPY deploy/Caddyfile /etc/caddy/Caddyfile
RUN caddy validate --config /etc/caddy/Caddyfile
