# UNTESTED. Multi-stage build: SPA + API in one image (SERVE_FRONTEND=true).
FROM node:22-alpine AS fe
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend ./
RUN npm run build

FROM node:22-alpine AS be
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend ./
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production SERVE_FRONTEND=true
WORKDIR /app
COPY --from=be /app/backend/dist backend/dist
COPY --from=be /app/backend/node_modules backend/node_modules
COPY --from=be /app/backend/package.json backend/package.json
COPY --from=fe /app/frontend/dist frontend/dist
WORKDIR /app/backend
EXPOSE 5000
CMD ["node","dist/server.js"]
