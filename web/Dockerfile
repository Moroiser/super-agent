# Multi-stage Dockerfile for Super Agent Web Portal + unprivileged Nginx reverse proxy.
FROM node:22-bookworm-slim AS build

ARG SUPER_AGENT_BRAND="Super Agent"
ARG SUPER_AGENT_FIELDS="example"
ARG SUPER_AGENT_CATALOG_PROJECTS="example-app,example-reference,example-tool"
ARG SUPER_AGENT_PUBLIC_ORIGIN="http://127.0.0.1:8080"

ENV SUPER_AGENT_BRAND=${SUPER_AGENT_BRAND} \
    SUPER_AGENT_FIELDS=${SUPER_AGENT_FIELDS} \
    SUPER_AGENT_CATALOG_PROJECTS=${SUPER_AGENT_CATALOG_PROJECTS} \
    SUPER_AGENT_PUBLIC_ORIGIN=${SUPER_AGENT_PUBLIC_ORIGIN}

WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY shared /app/shared
COPY web /app/web
RUN npm run build

FROM nginxinc/nginx-unprivileged:1-alpine

COPY web/nginx.example.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html/desktop

EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/api/v2/health >/dev/null 2>&1 || exit 1
