# DevConnect deployment runbook

This repository is configured for a single-instance Render API and a Vercel React/Vite frontend. MongoDB Atlas is the database and Cloudinary stores uploaded images. Keep the API and Socket.IO server on the same Render service.

## 1. Create the database and integrations

1. Create a MongoDB Atlas database and a dedicated application database user. Use a strong unique password and a network access rule appropriate for the Render service. Do not commit the connection string. An M0 cluster is suitable for a staging/portfolio demo; use a paid Atlas tier with backups for a customer-facing production service. Choose an Atlas region close to the Render region (the Blueprint currently selects Singapore) to reduce database latency.
2. Before the first deploy, check for legacy duplicate profiles in Atlas Shell with `db.profiles.aggregate([{ $group: { _id: "$user", count: { $sum: 1 }, ids: { $push: "$_id" } } }, { $match: { count: { $gt: 1 } } }])`. Resolve any duplicates before starting the new backend; startup creates a unique one-profile-per-user index and intentionally fails if existing data violates it.
3. Create a Cloudinary account and collect the cloud name, API key and API secret.
4. Create an OpenRouter API key. Set provider-side billing/spend limits as well; DevConnect's per-user request quota is not a dollar-spend cap.
5. Optionally create a read-only GitHub token to increase GitHub API limits and access private repositories. Do not grant write permissions unless a separately reviewed feature requires them.
6. Keep all provider credentials in Render environment variables. Never add them to Vite variables or frontend source.

## 2. Deploy the API to Render

First create the Vercel project (Root Directory `frontend`) so Vercel assigns its production `*.vercel.app` origin. You can leave its API environment variables unset until the Render service URL exists. Use that Vercel origin for `CORS_ORIGINS` and `FRONTEND_URL` below.

The root `render.yaml` defines the `devconnect-api` Node web service:

- Root directory: `backend`
- Build command: `npm ci`
- Start command: `npm start`
- Health check: `/health/ready`
- Plan: `0.5c-512mb` (smallest paid web-service plan; the free sleeping service is not suitable for a reliable real-time demo)
- Initial instance count: one
- The smallest paid plan is a starting point for a portfolio demo, not a capacity guarantee. Monitor CPU, memory, response times and WebSocket connections before increasing traffic.

Connect the GitHub repository to Render and create the Blueprint from `render.yaml`. Supply these environment values in the Render dashboard:

| Variable | Value |
|---|---|
| `MONGO_URI` | Atlas connection string for the DevConnect database |
| `CORS_ORIGINS` | Exact production Vercel origin, e.g. `https://your-app.vercel.app` |
| `FRONTEND_URL` | Same frontend origin, without a trailing slash |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `OPENROUTER_API_KEY` | OpenRouter API key |
| `GITHUB_TOKEN` | Optional read-only GitHub token; add manually in Render if needed |

Render generates `JWT_SECRET` for the service. Keep it stable across deploys; rotating it invalidates existing login tokens. Render supplies `PORT`; do not hard-code it. `TRUST_PROXY=1` is set for the Render reverse-proxy hop so rate limiting uses the client IP correctly.

Do not add more than one backend instance yet. General API rate limiting and online-presence tracking are process-local. Horizontal scaling requires a shared rate-limit store and a Socket.IO adapter/presence design first.

## MongoDB transaction and invitation-index requirements

Project membership removal/leave operations and invitation acceptance use MongoDB transactions. Production MongoDB must therefore be a replica set or a sharded cluster; MongoDB Atlas clusters satisfy this requirement. A standalone local `mongod` does not. For local development, run MongoDB as a single-node replica set before testing these workflows.

The API creates a unique partial index that permits only one `pending` invitation for each project/recipient pair. On startup it checks for legacy duplicate pending invitations and refuses to start if any are found rather than deleting or changing invitation records automatically. To locate duplicates in Atlas Data Explorer / mongosh, run:

```javascript
db.invitations.aggregate([
  { $match: { status: "pending" } },
  {
    $group: {
      _id: { project: "$project", receiver: "$receiver" },
      ids: { $push: "$_id" },
      count: { $sum: 1 }
    }
  },
  { $match: { count: { $gt: 1 } } }
]);
```

Review each group, retain the intended pending invitation, and change only redundant records to an appropriate historical status. Restart the API after cleanup so it can create the index.

## 3. Configure and deploy the frontend on Vercel

In the Vercel project created above, confirm its Root Directory is `frontend`.

- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm ci`

Set the following Vercel environment variables for Production, then redeploy the frontend so the Vite build picks them up. Preview deployments are not automatically trusted by the API: add each exact preview origin to Render's `CORS_ORIGINS` before enabling it, or keep previews disconnected from production data. Do not use a broad wildcard CORS origin.

| Variable | Value |
|---|---|
| `VITE_API_URL` | `https://<your-render-service>.onrender.com/api` |
| `VITE_SOCKET_URL` | `https://<your-render-service>.onrender.com` |

These are public build-time endpoint URLs, not secrets. The API config derives the Socket.IO origin from an absolute `VITE_API_URL` if `VITE_SOCKET_URL` is omitted, but setting both explicitly makes the deployment contract clear.

`frontend/vercel.json` includes the SPA rewrite needed for direct navigation and refresh on React Router routes, plus baseline browser security headers.

## 4. Verify the live deployment

After both services are deployed:

1. Open `https://<your-render-service>.onrender.com/health/live` and confirm HTTP 200.
2. Open `/health/ready` and confirm HTTP 200 with `database: connected`.
3. Confirm the Vercel origin is exactly present in Render's `CORS_ORIGINS` and `FRONTEND_URL` values.
4. Register a test account, sign in, refresh a protected route, and sign out.
5. Create a project, invite/join a second test account, create and assign a task, and test task comments and role restrictions.
6. Test direct messages from two separate browsers, including older-message pagination, search, edits, deletion, reactions, read receipts and reconnect behaviour.
7. Test project chat and confirm a removed member cannot rejoin or receive project-room events.
8. Upload an image to a post and a direct message and verify the Cloudinary asset loads.
9. Test every AI workflow with the configured OpenRouter key, including roadmap generation, AI chat, documentation, review, bug assistance and task-based starter-code generation.
10. Inspect browser console and Render logs for unexpected errors. Confirm no tokens or provider secrets are logged.

Do not announce the portfolio demo as live until these checks pass. Keep a test account separate from any personal account and do not use real private data in the demo.

## 5. Operations and rollback

- Keep Atlas backups enabled at a level appropriate to the data's value and test a restore procedure.
- Configure provider-side spend limits and monitor Cloudinary/OpenRouter usage.
- Keep Render and Vercel deployment history available for rollback.
- Do not horizontally scale the backend until shared rate limiting and cross-instance Socket.IO/presence are implemented and tested.
- Rotate any credentials that were ever committed, pasted into chats, or otherwise exposed. Updating `.env` alone does not invalidate a leaked credential.

## 6. Known release boundaries

This deployment is appropriate as a controlled portfolio/demo environment after the smoke tests pass. Do not represent it as a fully mature customer-facing SaaS yet:

- Browser authentication currently uses a bearer JWT in `localStorage`. This is convenient for the existing app but exposes the token to any successful same-origin script injection. A higher-assurance customer release should migrate to Secure, HttpOnly, SameSite cookies with CSRF protections and browser integration tests.
- Email verification, password reset and account recovery are not implemented. Use controlled demo accounts; do not onboard users who depend on account recovery.
- General rate limiting and online presence are process-local. Keep one API instance until shared rate limiting and a Socket.IO adapter/presence design are added.
- AI request quotas are per-user request limits, not provider spend limits. Configure hard spend limits at OpenRouter.
- Direct-message uploads currently support images only. Voice recording, video meetings and general file sharing remain planned capabilities, not shipped features.
- There is no automated browser end-to-end suite or external error-monitoring integration yet. Complete the live smoke-test checklist and monitor Render/Vercel logs during the demo.
- Baseline security headers are configured, but an enforcing Content Security Policy is not yet enabled. Validate Monaco workers, Cloudinary images and the Render WebSocket connection in a browser before adding a strict CSP allowlist.
