# Deployment

> The Docker files below and this procedure are **untested** in the build sandbox (no Docker there). The Node build itself was verified (`npm run build`, `node dist/server.js` starts and serves `/api/health`).

## Single server

```bash
cd backend && npm ci && npm run build
cd ../frontend && npm ci && VITE_UNIVERSITY_NAME="Your University" npm run build
# backend/.env: NODE_ENV=production, MONGODB_URI, secrets, CLIENT_URL=https://your.domain, SERVE_FRONTEND=true
cd ../backend && npm run create-admin   # with ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD set
npm start                                # serves API + built SPA on PORT
```

Put it behind an HTTPS reverse proxy (nginx/Caddy) that forwards `X-Forwarded-*`; production cookies are `Secure`. Use a MongoDB **replica set or Atlas** so multi-document transactions are real. Back up MongoDB and `UPLOAD_DIR`.

## Separate hosting

Serve `frontend/dist` from any static host; proxy `/api` and `/socket.io` to the API, or set `CLIENT_URL` to the SPA origin and keep both under one parent domain so the refresh cookie works.

## Docker (untested)

`docker compose up --build` using the provided `Dockerfile` and `docker-compose.yml` (MongoDB + app). Supply secrets through an `.env` file next to the compose file.

## Scaling notes

Socket.IO is single-instance (add the Redis adapter and sticky sessions to scale out). Uploads are on local disk (use shared storage or implement a cloud driver).
