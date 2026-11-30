# Deployment Guide

This project has two apps:

- `client/` — Next.js 16 frontend (deploy to Vercel)
- `server/` — Express API (deploy to Render, EC2, Railway, Fly, etc.)

They can run on different domains. Pick one of the two auth modes below.

---

## 1. Choose an auth mode

### Option A — Same-origin proxy (recommended)

The browser calls the Vercel domain, and Next.js proxies `/api/v1/*` to the API.
The refresh cookie is first-party, so Safari/Firefox third-party cookie blocking
does not break login, and the Next proxy can see the session.

**Client env**

```env
NEXT_PUBLIC_API_URL=https://your-app.vercel.app
API_PROXY_TARGET=https://your-api.onrender.com
DATABASE_URL=postgresql://...   # pooled URL
```

**Server env**

```env
NODE_ENV=production
CLIENT_ORIGIN=https://your-app.vercel.app
COOKIE_SAMESITE=lax
COOKIE_DOMAIN=
```

Note: Vercel's proxy may limit request bodies (around 4.5 MB). If you upload
large images in proxy mode, lower `MAX_FILE_SIZE` in
`server/src/lib/uploader.ts`, or use Option B for uploads.

---

### Option B — Direct cross-site calls

The browser calls the API domain directly. This is simpler, but the refresh
cookie is a third-party cookie, so some browsers may block it.

**Client env**

```env
NEXT_PUBLIC_API_URL=https://your-api.onrender.com
DATABASE_URL=postgresql://...   # pooled URL
```

**Server env**

```env
NODE_ENV=production
CLIENT_ORIGIN=https://your-app.vercel.app
COOKIE_SAMESITE=none
COOKIE_DOMAIN=
```

Both apps **must be HTTPS** for `SameSite=None; Secure` cookies.

---

### Option C — Custom subdomains (also good)

If you use `app.example.com` and `api.example.com`, they share a parent domain.

**Server env**

```env
COOKIE_SAMESITE=lax
COOKIE_DOMAIN=.example.com
```

**Client env**

```env
NEXT_PUBLIC_API_URL=https://api.example.com
```

This keeps the cookie first-party and avoids third-party cookie blocking.

---

## 2. Database setup

Use a hosted Postgres that supports **pgvector** (Neon, Supabase, RDS, etc.).

```bash
# 1. Enable pgvector
psql "$DATABASE_URL" -c "CREATE EXTENSION IF NOT EXISTS vector;"

# 2. Create the tables (first deploy only)
cd server
npm install
npm run db:push

# 3. Seed products and embeddings
npm run seed:products
npm run seed:embeddings
```

Notes:

- `server/drizzle/` only has incremental migrations. A brand-new database does
  not have the base `users`, `products`, or `searches` tables. Use
  `drizzle-kit push` for the first deploy, or generate and commit a baseline
  migration.
- Use a **pooled** connection string on Vercel because the Next app also queries
  the database through server actions.
- If your provider requires SSL, add `?sslmode=require` to `DATABASE_URL`, or set
  `DATABASE_SSL=true`.

---

## 3. API deployment (Render / EC2)

### Render

1. Create a **Web Service** from this repo.
2. Root directory: `server`
3. Build command: `npm ci && npm run build` (or just `npm ci`)
   - **Render does not run `npm install` on its own.** The Build Command is the
     only install step. If you set it to just `npm run build`, dependencies are
     never installed and you get
     `This is not the tsc command you are looking for`.
4. Start command: `npm start`
5. Health check path: `/health`
6. Add every variable from `server/.env.example` in the Render dashboard.
7. `npm start` sets `NODE_ENV=production` for you. You can also set it in the
   dashboard.
8. Do **not** hardcode `PORT`; Render provides it.
9. The API refuses to boot in production if a required variable is missing, so
   check the deploy logs if it exits immediately.

### EC2

1. Install Node.js **22.18+** (the app uses TypeScript type-stripping via `tsx`).
2. Run `npm install` and `npm run build` is not needed; `npm start` runs the TS
   entrypoint with `tsx`.
3. Put Nginx (or Caddy) in front and terminate HTTPS there.
4. Set `TRUST_PROXY=1` (or `2` if Cloudflare is also in front).
5. Keep the process alive with `pm2`, `systemd`, or Docker.

Example `pm2` command:

```bash
cd server
pm2 start npm --name cyberify-api -- start
```

`npm start` already sets `NODE_ENV=production`, so the fail-fast env check runs.

---

## 4. Frontend deployment (Vercel)

1. Import the repo.
2. Root directory: `client`
3. Framework preset: Next.js
4. Add the client env vars from `client/.env.example`.
5. Deploy.

`NEXT_PUBLIC_API_URL` is inlined at **build time**. If you change it, redeploy.

---

## 5. Required secrets

Generate strong values:

```bash
openssl rand -hex 32   # ACCESS_TOKEN_SECRET
openssl rand -hex 32   # REFRESH_TOKEN_SECRET
openssl rand -hex 32   # OTP_HASH_SECRET
```

Also set:

- `AI_GATEWAY_API_KEY` — vision + embeddings
- `CF_ENDPOINT`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`, `R2_BUCKET` — Cloudflare R2
- `R2_PUBLIC_BASE_URL` — optional; if empty, images are proxied through the API.
  In production, setting it to the bucket's public URL avoids image URLs that
  depend on request headers.
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL` — Resend must have a **verified domain**

---

## 6. Post-deploy checks

- `GET https://your-api/health` returns `{ "status": "ok" }`
- Signup sends an OTP email
- OTP verification logs you in
- Reloading the page keeps you logged in (refresh cookie works)
- `/profile` is protected when logged out
- Profile image upload works
- Image search works
- Text search and product pages work
- Browser console has no CORS errors

---

## 7. Common errors

| Symptom | Cause | Fix |
| --- | --- | --- |
| `blocked by CORS policy` | `CLIENT_ORIGIN` is wrong | Set it to the exact frontend origin, no trailing slash |
| Login works, reload logs out | Cookie not sent | Use HTTPS; set `COOKIE_SAMESITE=none` (direct) or use proxy mode |
| `/profile` redirects to `/login` while logged in | Proxy cannot see API cookie | Use proxy mode, or rely on `RequireAuth` (already handled) |
| `This is not the tsc command you are looking for` | Render build command skipped install | Set Build Command to `npm ci && npm run build` |
| `Missing required environment variables` | API booted without env | Add the missing vars from `server/.env.example` |
| `NEXT_PUBLIC_API_URL` build error | Vercel env missing | Set it in Vercel project settings |
| Images 404 | R2 bucket/public URL wrong | Set `R2_BUCKET` and optionally `R2_PUBLIC_BASE_URL` |
| Emails fail | Resend domain not verified | Verify the domain in Resend and update `RESEND_FROM_EMAIL` |
| DB connection errors | Local DB URL or SSL missing | Use the hosted pooled URL with `?sslmode=require` |
