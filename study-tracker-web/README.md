# Study Tracker Web + Poke MCP Server

Personal single-user study tracker: a React 19 + Vite SPA backed directly by
Cloud Firestore, plus a stateless MCP HTTP server (`mcp-server/`) that lets
Poke read and modify the same data through 22 tools.

- Design spec: `docs/superpowers/specs/2026-07-15-poke-mcp-integration-design.md`
- Implementation plan: `docs/superpowers/plans/2026-07-15-poke-mcp-integration.md`
- Deployment/ops runbook: `docs/superpowers/plans/2026-07-15-poke-mcp-deployment-and-recipe-runbook.md`

## Web app

```bash
npm install
npm run dev          # production Firestore — real data!
npm run lint
npm run build
npm run test:domain  # pure domain tests (node --test)
```

To develop safely against the Firestore Emulator (requires JDK 21+):

```bash
npx firebase-tools emulators:start --only firestore --project demo-study-tracker

VITE_USE_FIRESTORE_EMULATOR=true \
VITE_FIRESTORE_EMULATOR_HOST=127.0.0.1 \
VITE_FIRESTORE_EMULATOR_PORT=8080 \
VITE_FIREBASE_PROJECT_ID=demo-study-tracker \
npm run dev
```

The app shows a purple emulator banner when routed at the emulator; it refuses
emulator mode against a non-`demo-` project ID. Web-side emulator integration
tests:

```bash
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-study-tracker \
npm run test:web-emulator
```

## MCP server (`mcp-server/`)

Node 24 LTS, ESM, `@modelcontextprotocol/sdk` pinned at 1.29.0. Stateless
Streamable HTTP at `POST /mcp` behind a Bearer key; `GET /healthz` is the only
unauthenticated route.

```bash
cd mcp-server
npm install
npm test             # unit + protocol tests (no emulator needed)

FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-study-tracker \
npm run test:emulator

# Run locally against the emulator:
PORT=3000 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
GOOGLE_CLOUD_PROJECT=demo-study-tracker MCP_API_KEY=<local-only-key> \
npm start
```

Environment variables are documented in `mcp-server/.env.example` (names only,
never real values).

## Container image

The image builds from the `study-tracker-web/` context because the server
imports the shared domain from `src/domain/`:

```bash
docker build -f mcp-server/Dockerfile -t study-tracker-mcp:local .
docker run --rm -p 8080:8080 --env-file mcp-server/.env.local study-tracker-mcp:local
```

Cloud Build / Cloud Run deployment, IAM, secrets, verification, rollback, and
key rotation are covered step by step in the runbook.
