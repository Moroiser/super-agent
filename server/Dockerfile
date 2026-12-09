# Portable, zero-vendor multi-stage Dockerfile for Super Agent Core API.
FROM node:22-bookworm-slim AS dependencies

WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3010 \
    SUPER_AGENT_DATA_DIR=/data \
    SUPER_AGENT_AI_PROVIDER=none

WORKDIR /app
COPY --from=dependencies /app/server/node_modules /app/server/node_modules
COPY server/package.json server/package-lock.json /app/server/
COPY server/src /app/server/src
COPY server/scripts /app/server/scripts
COPY shared /app/shared

RUN mkdir -p /data && chown -R node:node /data /app

USER node
WORKDIR /app/server
EXPOSE 3010
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3010/api/v2/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
