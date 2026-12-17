# syntax=docker/dockerfile:1
# Build từ GỐC monorepo: docker build -f apps/api/Dockerfile .
FROM node:22-alpine AS base
RUN npm install -g pnpm@12
WORKDIR /app

# ---- cài toàn bộ deps + build
FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/pos/package.json apps/pos/
COPY apps/shop/package.json apps/shop/
RUN pnpm install --frozen-lockfile --filter api...
COPY apps/api apps/api
RUN pnpm --filter api build

# ---- chỉ deps production
FROM base AS prod-deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/pos/package.json apps/pos/
COPY apps/shop/package.json apps/shop/
RUN pnpm install --frozen-lockfile --prod --filter api...

# ---- image chạy
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY apps/api/drizzle ./apps/api/drizzle
COPY apps/api/package.json ./apps/api/
WORKDIR /app/apps/api
# Thư mục ảnh sản phẩm (mount volume ở docker-compose.prod.yml)
RUN mkdir -p /app/apps/api/uploads && chown node:node /app/apps/api/uploads
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1
# migrate trước, rồi chạy API
CMD ["sh", "-c", "node dist/scripts/migrate.js && exec node dist/main.js"]
