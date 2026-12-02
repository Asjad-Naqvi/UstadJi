# Hosted Android builds

The mobile APK talks only to the backend over HTTPS. The backend owns database
credentials, JWT signing, booking authorization, and model access.

## Backend

Deploy the `backend` directory with Node 22. Use:

```sh
npm ci --include=dev && npm run prisma:generate && npm run build
npm run start:prod
```

Set `DATABASE_URL` and a private `JWT_SECRET` as hosting secrets, and set
`NODE_ENV=production`. The host supplies `PORT`. Verify `/health` responds before
building the APK. Apply migrations using the existing migration workflow; do not
run `db push`, reset, or seed against the existing database.

Leave `AGENT_ALLOW_BOOKINGS=false` and `AGENT_SIMULATE_BOOKINGS=false` unless
chat booking writes are explicitly enabled for the deployment. These flags do
not disable the ordinary authenticated booking API.

## Mobile

The `preview` and `production` profiles in `eas.json` set
`EXPO_PUBLIC_API_BASE_URL=https://ustadji-production.up.railway.app`. This is
public configuration, never a database URL or secret. If the backend moves,
update both profiles to the verified HTTPS origin, without a trailing slash.

The initial Railway deployment uses the account's no-card trial allowance.
Check Railway usage and plan limits before relying on it for ongoing hosting.
Chat booking writes are disabled on this deployment.

Preview and production configuration checks reject missing API addresses,
HTTP, private-network addresses, and embedded credentials. Development through
Metro may still discover the PC's address. Release builds have no hardcoded
PC IP fallback.

Changing the address requires rebuilding and reinstalling the APK. A successful
cloud build alone does not prove that login or chat can reach a backend.

## Hosted chat model

The current backend uses the Ollama `/api/chat` protocol with
`OLLAMA_MODEL=qwen3.5:2b-q4_K_M`. A hosted backend cannot reach Ollama at
`127.0.0.1` on your PC. It needs a separately hosted, protected inference service
or Ollama running alongside the backend with adequate memory. Do not expose an
unauthenticated Ollama port publicly or promise model-backed chat before
verifying inference from the deployed backend.
