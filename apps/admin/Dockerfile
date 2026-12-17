# syntax=docker/dockerfile:1
# Build từ GỐC monorepo: docker build -f apps/admin/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://.../api .
FROM node:22-alpine AS build
RUN npm install -g pnpm@12
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/pos/package.json apps/pos/
COPY apps/shop/package.json apps/shop/
RUN pnpm install --frozen-lockfile --filter admin...
COPY apps/admin apps/admin
# NEXT_PUBLIC_* được nhúng vào JS lúc build
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter admin build

FROM node:22-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/admin/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/admin/.next/static ./apps/admin/.next/static
COPY --from=build --chown=node:node /app/apps/admin/public ./apps/admin/public
USER node
EXPOSE 3000
CMD ["node", "apps/admin/server.js"]
