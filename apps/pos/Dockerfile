# syntax=docker/dockerfile:1
# Build từ GỐC monorepo: docker build -f apps/pos/Dockerfile --build-arg VITE_API_URL=https://.../api .
FROM node:22-alpine AS build
RUN npm install -g pnpm@12
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/pos/package.json apps/pos/
COPY apps/shop/package.json apps/shop/
RUN pnpm install --frozen-lockfile --filter pos...
COPY apps/pos apps/pos
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
RUN pnpm --filter pos build

FROM nginx:1.27-alpine
COPY apps/pos/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/pos/dist /usr/share/nginx/html
EXPOSE 80
