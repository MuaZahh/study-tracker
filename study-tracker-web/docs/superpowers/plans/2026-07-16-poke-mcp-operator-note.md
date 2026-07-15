# Poke MCP Production Operator Note

Recorded: 2026-07-16 (`Asia/Colombo`)

This note intentionally contains no bearer key, service-account credential, or private study content.

## Live deployment

- Google Cloud project: `study-tracker-56d8c`
- Region: `asia-south1`
- Cloud Run service: `study-tracker-mcp`
- Ready revision receiving 100% traffic: `study-tracker-mcp-00003-49q`
- Container image: `asia-south1-docker.pkg.dev/study-tracker-56d8c/study-tracker/mcp:a257e746069d7f6c727219ede1fc61853153a335`
- Health URL: `https://study-tracker-mcp-214027867172.asia-south1.run.app/health`
- MCP URL: `https://study-tracker-mcp-214027867172.asia-south1.run.app/mcp`
- Runtime identity: `study-tracker-mcp@study-tracker-56d8c.iam.gserviceaccount.com`
- Runtime limits: scale-to-zero, maximum one instance, concurrency 20, timeout 60 seconds, 512 MiB
- Secret Manager secret: `study-tracker-mcp-api-key`, pinned to enabled version 2
- The exposed first version was permanently destroyed after rotation.

## Poke

- Integration display name: `study-tracker`
- Integration ID: `96202a7e-65a5-4da7-8d5d-715206ec21d6`
- Tool discovery: all 22 tools visible; no legacy SSE compatibility endpoint required
- Poke-identified requests observed in Cloud Run logs after reconnection: 13
- Recipe: not created
- Daily automation: not created yet

Send this as one message to Poke to finish the personal schedule:

```text
Using my study-tracker integration, create and enable a recurring automation for 07:00 every day in Asia/Colombo. At each run, call get_today and message me a concise study briefing with overdue revisions oldest first, then revisions due today, then sessions studied today. Never hide dismissed overdue work. Do not change any study data during the briefing.
```

Then open **Automations → Scheduled** and verify the entry is enabled and displays `07:00 AM`. Poke uses the account's local time zone; the account must remain set to `Asia/Colombo`. Record the automation ID here once Poke exposes it.

For ordinary use, message Poke naturally, for example:

- `What do I have to do today?`
- `Log that I learned cellular respiration in Biology.`
- `Show my recent learning logs about respiration.`
- `Mark the Biology revision due today complete.`

Poke should ask for clarification when a subject or revision is ambiguous. Destructive operations require an explicit request.

## Verification evidence

- `GET /health` returned `{ "status": "ok", "version": "0.1.0" }`.
- Wrong bearer authentication returned HTTP 401.
- Rotated bearer authentication completed MCP initialization.
- Production `get_today` returned date `2026-07-16`, 381 overdue revisions, one due-today revision, and zero sessions today.
- Cloud Run logs reviewed after deployment contained no server errors or bearer values.
- Reviewed Firestore rules/indexes are deployed. The prior rules backup is outside the repository at `/Users/zaheemnazoordeen/study-tracker-backups/firestore-rules-pre-poke-2026-07-16.json`.

The scheduled feature is accepted only after the next real 07:00 message arrives and its counts/order match `get_today`.

## Cost posture

No always-on instance or Cloud Scheduler job exists. The service scales to zero and is capped at one instance. The workload is expected to be tiny and likely within Google Cloud free quotas, but billing is usage-based and zero cost is not guaranteed. Check Cloud Billing if usage changes.
