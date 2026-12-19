FROM node:22-bookworm-slim
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH TZ=UTC
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig*.json ./
COPY packages ./packages
RUN --mount=type=cache,id=outrn-cloud-pnpm,target=/pnpm/store \
    pnpm --filter outrn --filter @outrn/cli... install --store-dir /pnpm/store --frozen-lockfile \
    && pnpm typecheck
COPY deploy/import.mjs ./deploy/
USER node
ENTRYPOINT ["node", "packages/cli/dist/main.js"]
