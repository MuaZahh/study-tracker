# syntax=docker/dockerfile:1
# Cloud Run image for the Study Tracker MCP server.
#
# BUILD CONTEXT: study-tracker-web/ (the app root), NOT this directory,
# because the server imports the shared domain from ../src/domain:
#
#   docker build -f mcp-server/Dockerfile -t study-tracker-mcp:local .
#
# Node 24 LTS pinned to an exact patch. For extra supply-chain rigidity,
# resolve and append the digest on a machine with Docker:
#   docker pull node:24.14.0-slim && docker images --digests node
FROM node:24.14.0-slim AS deps

WORKDIR /app/mcp-server
COPY mcp-server/package.json mcp-server/package-lock.json ./
RUN npm ci --omit=dev

FROM node:24.14.0-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

COPY --from=deps /app/mcp-server/node_modules ./mcp-server/node_modules
COPY mcp-server/package.json ./mcp-server/package.json
COPY mcp-server/src ./mcp-server/src
# Shared pure domain module used by both the web app and this server.
COPY src/domain ./src/domain

# The official Node images ship a non-root "node" user.
USER node

WORKDIR /app/mcp-server
EXPOSE 8080

# index.js listens on 0.0.0.0:$PORT (Cloud Run injects PORT) and handles
# SIGTERM/SIGINT for graceful shutdown.
CMD ["node", "src/index.js"]
