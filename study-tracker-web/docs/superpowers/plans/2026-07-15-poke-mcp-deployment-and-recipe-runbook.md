# Poke MCP — Deployment and Recipe Runbook

**Date:** 2026-07-15  
**Scope:** Private single-user deployment for `study-tracker-56d8c`  
**Design:** `docs/superpowers/specs/2026-07-15-poke-mcp-integration-design.md`  
**Build plan:** `docs/superpowers/plans/2026-07-15-poke-mcp-integration.md`

This runbook is executed only after Task 11 of the implementation plan passes. Commands contain placeholders and no real secrets. Never paste the MCP key into chat, a Git file, command output captured in a ticket, or a Poke prefilled URL.

## 1. Required Local Tools and Sessions

- Node.js 24 LTS
- npm
- Docker
- Firebase CLI
- Google Cloud CLI (`gcloud`)
- Poke CLI (`npx poke@latest`)
- An authenticated browser session for Poke Kitchen

Verify:

```bash
node --version
npm --version
docker --version
firebase --version
gcloud --version
npx poke@latest whoami
```

Expected: every command succeeds, Node major version is 24, and `whoami` shows the intended Poke account.

## 2. Local Release Gate

From `study-tracker-web`:

```bash
npm ci
npm run test:domain
npm run lint
npm run build
cd mcp-server
npm ci
npm test
```

Then return to the web app directory and run emulator integration tests documented by the implementation:

```bash
firebase emulators:exec --only firestore "cd mcp-server && npm run test:emulator"
```

Build the production-shaped image:

```bash
docker build -f mcp-server/Dockerfile -t study-tracker-mcp:local .
```

The repository-root `.dockerignore` and `.gcloudignore` are strict allowlists.
Before any remote build, verify the upload manifest contains only
`mcp-server/**`, `src/domain/**`, and the ignore files:

```bash
gcloud meta list-files-for-upload
```

Never submit a build if archives, keystores, environment files, screenshots, or
other workspace projects appear in that list.

Do not proceed if any command fails.

## 3. Local Poke Tunnel Gate

1. Start Firestore with a `demo-...` project ID. Start the browser with `VITE_USE_FIRESTORE_EMULATOR=true` plus explicit emulator host/port and confirm its visible emulator marker. Start the server with `FIRESTORE_EMULATOR_HOST` and the same demo project plus a disposable local key.
2. In another terminal:

   ```bash
   npx poke@latest login
   npx poke@latest tunnel http://localhost:3000/mcp -n "Study Tracker Local"
   ```

3. Verify the conversational suite:
   - read today;
   - list subjects;
   - add and remove a fixture session;
   - complete a fixture revision explicitly;
   - create/search/update/delete a fixture learning log;
   - reject an invalid destructive confirmation.
4. Confirm the emulator and open local web app show identical final data.
5. Disconnect/delete the temporary local integration after the gate.

## 4. Back Up Production Data

Before the first deployment:

1. Open the production web app.
2. Open **Backup & Restore**.
3. Create a manual backup named `Before Poke MCP launch`.
4. Export it as JSON.
5. Store it outside the repository.
6. Confirm it contains subjects and dismissed revisions and can be parsed as JSON.

No automated release step may replace this manual recovery checkpoint.

## 5. Deploy and Verify the Realtime Web App

The current repository does not declare Firebase Hosting, so do not assume where the SPA is deployed.

1. Identify the existing production host from project documentation, deployment dashboard, DNS, or the live app URL.
2. Record the current production release/deployment ID and the host-specific rollback command.
3. In Firebase Console, copy the currently deployed Firestore rules into a dated file outside the repository for rollback.
4. Verify `firestore.rules` explicitly reflects the accepted private single-user browser posture.
5. Deploy rules and indexes:

   ```bash
   firebase deploy \
     --only firestore:rules,firestore:indexes \
     --project=study-tracker-56d8c
   ```

6. Deploy the built SPA through the actual existing host’s documented command. Examples are intentionally not guessed here; use that host’s current project/link configuration.
7. Verify the live asset/release ID changed to the intended commit.
8. With two production browser tabs, verify command changes synchronize, subject selection stays valid, and an open calendar modal refreshes.
9. Verify Learning Log create/edit/delete in production.
10. Run every planned compound query against real Firestore; the emulator does not enforce production index requirements.
11. Do not enable MCP write tools until this section passes.

If any check fails, roll the SPA back through the recorded host release and restore the captured prior Firestore rules through Firebase Console/CLI.

## 6. Select Google Cloud Project and Region

Authenticate and set the project:

```bash
gcloud auth login
gcloud config set project study-tracker-56d8c
gcloud config get-value project
```

Expected project: `study-tracker-56d8c`.

Discover the Firestore location:

```bash
gcloud firestore databases describe \
  --database='(default)' \
  --project=study-tracker-56d8c \
  --format='value(locationId)'
```

Choose a Cloud Run region that is compatible with and near that Firestore location. Record it locally as `<REGION>`. Do not hard-code a guessed region before running the describe command.

## 7. Enable Required APIs

```bash
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  firestore.googleapis.com \
  secretmanager.googleapis.com \
  iam.googleapis.com \
  --project=study-tracker-56d8c
```

Verify each is enabled:

```bash
gcloud services list \
  --enabled \
  --project=study-tracker-56d8c \
  --filter='NAME:(run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com firestore.googleapis.com secretmanager.googleapis.com iam.googleapis.com)'
```

## 8. Create Runtime Service Identity

Create once:

```bash
gcloud iam service-accounts create study-tracker-mcp \
  --display-name='Study Tracker MCP runtime' \
  --project=study-tracker-56d8c
```

Runtime identity:

```text
study-tracker-mcp@study-tracker-56d8c.iam.gserviceaccount.com
```

Grant Firestore data access:

```bash
gcloud projects add-iam-policy-binding study-tracker-56d8c \
  --member='serviceAccount:study-tracker-mcp@study-tracker-56d8c.iam.gserviceaccount.com' \
  --role='roles/datastore.user'
```

Do not grant Owner, Editor, Firebase Admin, or service-account-key creation permissions.

Identify the deployer account and verify it can build/deploy and attach the runtime identity:

```bash
gcloud config get-value account

gcloud iam service-accounts add-iam-policy-binding \
  'study-tracker-mcp@study-tracker-56d8c.iam.gserviceaccount.com' \
  --member='user:<DEPLOYER_EMAIL>' \
  --role='roles/iam.serviceAccountUser' \
  --project=study-tracker-56d8c
```

The deployer also needs Cloud Run Admin (or equivalent deploy permissions) and Cloud Build Editor/Builds Editor. Check existing project IAM first; grant only missing roles to `<DEPLOYER_EMAIL>` rather than assuming Owner covers every service-account binding.

## 9. Create the MCP API-Key Secret

Generate a high-entropy key using a password manager or a local secure mechanism. Save it in the password manager because the same value must be entered into Poke once. Do not print it into captured terminal logs.

Create the secret container:

```bash
gcloud secrets create study-tracker-mcp-api-key \
  --replication-policy='automatic' \
  --project=study-tracker-56d8c
```

Add the generated value interactively from a temporary protected file or stdin:

```bash
gcloud secrets versions add study-tracker-mcp-api-key \
  --data-file=- \
  --project=study-tracker-56d8c
```

Grant only the runtime identity access:

```bash
gcloud secrets add-iam-policy-binding study-tracker-mcp-api-key \
  --member='serviceAccount:study-tracker-mcp@study-tracker-56d8c.iam.gserviceaccount.com' \
  --role='roles/secretmanager.secretAccessor' \
  --project=study-tracker-56d8c
```

Expected: secret has at least one enabled version, and the runtime identity is a Secret Accessor.

## 10. Create Artifact Registry Repository

Create once in `<REGION>`:

```bash
gcloud artifacts repositories create study-tracker \
  --repository-format=docker \
  --location='<REGION>' \
  --description='Study Tracker deployment images' \
  --project=study-tracker-56d8c
```

Image naming convention:

```text
<REGION>-docker.pkg.dev/study-tracker-56d8c/study-tracker/mcp:<GIT_SHA>
```

Use the full Git commit SHA as the immutable deployment tag. Never deploy only `latest`.

## 11. Build and Push the Image

Determine which service account Cloud Build will use and grant it write access to this Artifact Registry repository:

```bash
gcloud builds get-default-service-account \
  --project=study-tracker-56d8c

gcloud artifacts repositories add-iam-policy-binding study-tracker \
  --location='<REGION>' \
  --member='serviceAccount:<BUILD_SERVICE_ACCOUNT>' \
  --role='roles/artifactregistry.writer' \
  --project=study-tracker-56d8c
```

Replace `<BUILD_SERVICE_ACCOUNT>` with the exact output of the first command. Do not assume whether the project uses the legacy Cloud Build or Compute Engine default identity.

From `study-tracker-web/` (the build context that contains both `mcp-server/` and the shared `src/domain/`), define `<IMAGE>` using the chosen region and current commit SHA, then submit that context through the dedicated build config:

```bash
gcloud builds submit . \
  --config=mcp-server/cloudbuild.yaml \
  --substitutions='_IMAGE=<REGION>-docker.pkg.dev/study-tracker-56d8c/study-tracker/mcp:<GIT_SHA>' \
  --project=study-tracker-56d8c
```

Verify the tag exists:

```bash
gcloud artifacts docker images list \
  '<REGION>-docker.pkg.dev/study-tracker-56d8c/study-tracker/mcp' \
  --include-tags \
  --project=study-tracker-56d8c
```

## 12. Deploy Cloud Run

Poke must reach the endpoint without a Google IAM token, so Cloud Run network invocation is unauthenticated. The MCP Bearer middleware is the application access boundary.

```bash
gcloud run deploy study-tracker-mcp \
  --image='<REGION>-docker.pkg.dev/study-tracker-56d8c/study-tracker/mcp:<GIT_SHA>' \
  --region='<REGION>' \
  --platform=managed \
  --service-account='study-tracker-mcp@study-tracker-56d8c.iam.gserviceaccount.com' \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=1 \
  --concurrency=20 \
  --timeout=60 \
  --memory=512Mi \
  --cpu=1 \
  --set-env-vars='GOOGLE_CLOUD_PROJECT=study-tracker-56d8c,FIRESTORE_USER_ID=default-user,STUDY_TIME_ZONE=Asia/Colombo,LOG_LEVEL=info' \
  --set-secrets='MCP_API_KEY=study-tracker-mcp-api-key:1' \
  --project=study-tracker-56d8c
```

Pin the numeric secret version used above. On rotation, deploy a new Cloud Run revision referencing the new numeric version.

Capture service URL and revision:

```bash
gcloud run services describe study-tracker-mcp \
  --region='<REGION>' \
  --project=study-tracker-56d8c \
  --format='yaml(status.url,status.latestReadyRevisionName,status.traffic)'
```

## 13. Verify Production Before Connecting Poke

### Health

```bash
curl --fail --silent --show-error 'https://<CLOUD_RUN_HOST>/healthz'
```

Expected: HTTP 200 and a small status/version object.

### Authentication rejection

```bash
curl --silent --show-error \
  --output /dev/null \
  --write-out '%{http_code}\n' \
  --request POST \
  --header 'Content-Type: application/json' \
  --data '{}' \
  'https://<CLOUD_RUN_HOST>/mcp'
```

Expected: `401`.

### Authenticated protocol

Use MCP Inspector with the key entered through its secure header configuration. Verify initialize and tools/list. Do not place the real key in a saved shell command.

Expected tool names:

```text
get_today
list_subjects
get_subject
get_calendar
search_learning_logs
add_subject
delete_subject
set_subject_level
add_chapter
delete_chapter
set_chapter_completed
reorder_chapters
add_study_session
delete_study_session
set_revision_completed
complete_overdue_revisions
dismiss_overdue_revisions
record_past_paper
delete_past_paper
log_learning
update_learning_log
delete_learning_log
```

If initialization fails, inspect Cloud Run logs before changing transport:

```bash
gcloud run services logs read study-tracker-mcp \
  --region='<REGION>' \
  --project=study-tracker-56d8c \
  --limit=100
```

## 14. Connect Poke

### Web flow

1. Open [Poke Integrations](https://poke.com/integrations/new).
2. Name: `Study Tracker`.
3. Server URL: `https://<CLOUD_RUN_HOST>/mcp`.
4. API key: paste the value stored in the password manager.
5. Create the integration.
6. Confirm Poke discovers the expected tools.
7. If the list is stale, use the integration’s resync/refresh action.

### Optional CLI flow

Only if preferred and the key can be supplied without exposing it in shared shell history:

```bash
npx poke@latest mcp add 'https://<CLOUD_RUN_HOST>/mcp' -n 'Study Tracker' -k '<MCP_API_KEY>'
```

The web flow is preferred for the production key.

## 15. Create the Private Recipe and Automation

1. Open [Poke Kitchen](https://poke.com/kitchen).
2. Create Recipe.
3. Name: `Daily Study Companion`.
4. Keep it private/personal.
5. Add required integration: `Study Tracker`.
6. No onboarding questions are required for this single-user setup.
7. Use this first-message behavior exactly:

   ```text
   Use my Study Tracker integration as the source of truth for study work.
   Every day at 07:00 Asia/Colombo, call get_today and send a concise briefing:
   overdue items first, then due-today revisions, then today's study sessions.
   When I say I learned something, call log_learning. Ask only for a subject if it
   cannot be inferred. Never mark, delete, or bulk-complete anything unless my
   message clearly requests that state change. After every write, briefly confirm
   what changed using the tool result. Do not invent IDs, subjects, chapters, dates,
   or completion states.
   ```

8. Install/use the Recipe on the owner’s Poke account.
9. Explicitly message Poke: “Create and enable the recurring automation described above for 07:00 every day in Asia/Colombo.”
10. Inspect the resulting automation and record its identifier, enabled state, schedule, and time zone. Recipe prose alone is not proof that scheduling occurred.
11. If Poke cannot create or expose an inspectable automation, stop and implement the documented Cloud Scheduler + Poke inbound API fallback before acceptance.

Publishing and referral sharing are not part of this setup.

### Conditional deterministic fallback

Use this only when Poke cannot create or expose an inspectable recurring automation.

1. In Poke Kitchen → API Keys, create a V2 inbound API key and store it in the password manager.
2. Add it to Secret Manager as `poke-inbound-api-key`; grant the MCP runtime service account Secret Accessor on that secret.
3. Implement/test `mcp-server/src/sendDailyPoke.js` to POST this body to `https://poke.com/api/v1/inbound/api-message`:

   ```json
   {
     "message": "Use the Study Tracker integration. Call get_today now and send my concise daily briefing: overdue first, due today second, today's sessions third. Do not modify study data."
   }
   ```

4. Deploy the already-built image as a Cloud Run Job, overriding its command to `node mcp-server/src/sendDailyPoke.js` and injecting `POKE_API_KEY` from the numeric secret version.
5. Create `study-tracker-scheduler@study-tracker-56d8c.iam.gserviceaccount.com` with permission to invoke only that job.
6. Enable `cloudscheduler.googleapis.com` and create an HTTP scheduler job with:
   - schedule: `0 7 * * *`;
   - time zone: `Asia/Colombo`;
   - method: POST;
   - URI: `https://run.googleapis.com/v2/projects/study-tracker-56d8c/locations/<REGION>/jobs/study-tracker-daily-poke:run`;
   - OAuth service account: the scheduler identity above.
7. Execute the Cloud Run Job manually, confirm Poke receives the inbound message and calls `get_today`, then verify the scheduled job’s next-run time.

The inbound API key is separate from `MCP_API_KEY` and must never be placed in Cloud Scheduler headers or repository files.

## 16. Production Smoke Test

Run in this order:

1. Read and record the encoded production user-document size. Stop for the subcollection migration plan at/above 750,000 bytes.
2. Ask: “Using Study Tracker, list my subjects.”
3. Ask: “What do I have to do today?”
4. Create a reversible learning note clearly labeled as a smoke test with a fresh idempotency key.
5. Replay that same key and verify no duplicate note.
6. Verify it appears in the open web app without refresh.
7. Search for the note through Poke, including a test whose match is beyond the first result page when fixture data permits.
8. Delete the smoke-test note through Poke.
9. Add a study session only if a real session should be recorded; do not create fake production study data merely for testing.
10. If an incomplete revision genuinely exists, explicitly set it complete and confirm the web checkbox updates.
11. Inspect MCP audit and idempotency records plus Cloud Run logs.

Success means the browser and Poke return the same data, realtime updates work, and logs contain no key.

## 17. Daily Automation Acceptance

Before the first scheduled run, record expected counts from the web app:

```text
overdue = __
due today = __
sessions today = __
```

At/after 07:00 Asia/Colombo, verify:

- message arrives once;
- overdue is first and oldest-first;
- due today follows;
- today’s sessions follow;
- counts and names match the app;
- no write tool was invoked.

One successful scheduled run closes the initial rollout.

## 18. Troubleshooting Order

### No daily message

1. Check Poke automation exists, is enabled, and uses `Asia/Colombo`.
2. Call `get_today` manually from Poke.
3. Check Poke integration status and resync tools.
4. Check `/healthz`.
5. Read Cloud Run logs around 07:00.
6. If manual Poke works, the problem is scheduling/Recipe configuration, not MCP.
7. If the automation exists, diagnose and repair it. The Scheduler fallback applies when Poke cannot create or expose an inspectable automation, not automatically after a delivery miss.

### Poke says a tool is unavailable

1. Check Cloud Run latest ready revision and traffic.
2. Check secret access/startup failures.
3. Resync Poke tools.
4. Verify `/mcp` with Inspector.
5. Only if Inspector succeeds and Poke still cannot initialize, execute the evidence-gated legacy `/sse` compatibility task.

### Web app does not update

1. Refresh once and compare Firestore state.
2. Check browser console for `onSnapshot` errors.
3. Verify the broad autosave effects were removed.
4. Verify `selectedSubject` is derived from ID.
5. Check Firestore rules and active project configuration.

### Write changed the wrong record

1. Disable the Poke integration immediately.
2. Identify audit request ID/tool arguments.
3. Restore from the pre-change backup where applicable.
4. Add a regression fixture/test for the resolution ambiguity.
5. Fix and redeploy before reconnecting.

## 19. Rollback

List revisions:

```bash
gcloud run revisions list \
  --service=study-tracker-mcp \
  --region='<REGION>' \
  --project=study-tracker-56d8c
```

Send all traffic to the last known healthy revision:

```bash
gcloud run services update-traffic study-tracker-mcp \
  --region='<REGION>' \
  --to-revisions='<HEALTHY_REVISION>=100' \
  --project=study-tracker-56d8c
```

On the first release there may be no prior healthy revision. In that case, disable the Poke automation/integration first, then delete the Cloud Run service or remove public invocation until a fixed revision is ready:

```bash
gcloud run services delete study-tracker-mcp \
  --region='<REGION>' \
  --project=study-tracker-56d8c
```

Then:

1. disable the Poke daily automation;
2. disconnect the Poke integration if writes are unsafe;
3. roll the SPA back to the production release recorded in Section 5;
4. restore the prior Firestore rules captured in Section 5 if the new rules caused the incident;
5. restore data through Backup & Restore only when data was actually corrupted;
6. preserve Cloud Run logs and MCP audit records for diagnosis.

The Firestore metadata and learning-log subcollection are additive, so application rollback does not require a destructive database migration.

## 20. Key Rotation

1. Generate/store a new key in the password manager.
2. Add it as a new numeric Secret Manager version.
3. Deploy a new Cloud Run revision pinned to that version.
4. Immediately update/reconnect the Poke integration with the new value.
5. Verify initialize and one read call.
6. Disable the old Secret Manager version.
7. Confirm the old key receives 401.

This creates a brief maintenance window because the personal server accepts one key. Do not add multi-key rotation complexity unless zero-downtime rotation becomes necessary.

## 21. Routine Operations

- Review Cloud Run errors when a Poke call fails.
- Keep SDK v1 pinned until v2 is stable and explicitly tested with Poke.
- Rotate the API key after suspected exposure.
- Export a manual backup before large MCP tool-surface changes.
- Keep the Poke Recipe private.
- Re-run tunnel and emulator gates before every change to mutation semantics.
