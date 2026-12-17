# syntax=docker/dockerfile:1
# Build từ GỐC monorepo: docker build -f apps/shop/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://.../api --build-arg NEXT_PUBLIC_SHOP_TENANT=demo .
FROM node:22-alpine AS build
RUN npm install -g pnpm@12
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/pos/package.json apps/pos/
COPY apps/shop/package.json apps/shop/
RUN pnpm install --frozen-lockfile --filter shop...
COPY apps/shop apps/shop
# NEXT_PUBLIC_* được nhúng vào JS lúc build
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SHOP_TENANT=demo
ARG NEXT_PUBLIC_SHOP_BANK=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_PUBLIC_SHOP_TENANT=$NEXT_PUBLIC_SHOP_TENANT NEXT_PUBLIC_SHOP_BANK=$NEXT_PUBLIC_SHOP_BANK NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter shop build

FROM node:22-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/shop/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/shop/.next/static ./apps/shop/.next/static
COPY --from=build --chown=node:node /app/apps/shop/public ./apps/shop/public
USER node
EXPOSE 3000
CMD ["node", "apps/shop/server.js"]
