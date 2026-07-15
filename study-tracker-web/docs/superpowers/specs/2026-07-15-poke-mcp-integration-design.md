# Poke MCP Integration — Design Specification

**Date:** 2026-07-15
**Status:** Ready for implementation
**Owner:** Single-user Study Tracker web app
**Companion plan:** `docs/superpowers/plans/2026-07-15-poke-mcp-integration.md`
**Operations runbook:** `docs/superpowers/plans/2026-07-15-poke-mcp-deployment-and-recipe-runbook.md`

## 1. Objective

Connect Poke to this web app so the owner can use natural-language messages to:

- receive a daily summary of study work due today and overdue;
- ask questions about subjects, chapters, sessions, revisions, and past papers;
- add study activity and mark work complete;
- record and search short notes about newly learned material; and
- see Poke-originated changes appear in the web app without manually refreshing.

This is a personal integration for one user. It is not a public Recall product integration, does not add app accounts, and does not attempt to support multiple Poke users.

## 2. User Experience

### 2.1 Conversational examples

- “What do I have to do today?”
- “What is overdue in Physics?”
- “I studied vectors today. Log the session.”
- “Mark the Day 7 revision for vectors complete.”
- “Add electrochemistry as a Chemistry chapter.”
- “I learned that ATP synthase is driven by a proton gradient. Log that under Biology.”
- “What have I logged about cellular respiration?”
- “Record 72 for October/November 2025 Physics Paper 2; waves and electricity were difficult.”

### 2.2 Daily message

At 07:00 in `Asia/Colombo`, Poke should call `get_today` and send a compact briefing in this order:

1. overdue revisions, oldest first;
2. revisions due today;
3. study sessions already planned/logged for today; and
4. a caught-up message when all three lists are empty.

Poke owns the schedule and message delivery. The MCP server only supplies current data when called. This avoids adding Cloud Scheduler and an outbound Poke API key unless Poke’s recipe automation proves unreliable in production.

## 3. Current-State Findings

### 3.1 Application architecture

- React 19 + Vite 7 single-page app.
- Browser Firebase SDK talks directly to Firestore.
- All study data is stored in `userData/default-user`.
- `subjects` is a nested array containing chapters, past papers, study sessions, and revisions.
- `dismissedRevisions` is an array on the same document.
- Backups are stored in `userData/default-user/backups/{backupId}`.
- There is no application authentication, backend server, Firestore rules file, automated test suite, or implemented `functions/` directory.
- `firebase.json` refers to `functions/`, but that directory does not exist.

### 3.2 Existing write behavior

`App.jsx` owns all business logic. It updates React state, and broad `useEffect` handlers save the entire `subjects` or `dismissedRevisions` value after state changes. This creates two MCP-specific problems:

1. an open browser tab does not receive a remote MCP update because the app only loads once; and
2. a stale open tab can overwrite an MCP update by later saving its complete local array.

The integration must therefore include a small persistence refactor. Adding a standalone MCP script without this refactor is not considered complete.

### 3.3 Existing domain behavior to preserve

- Subject levels normalize to `A1` or `A2`.
- Study sessions reference a chapter by `chapterName`.
- A study session generates revisions at days 3, 7, 14, and 30.
- Maintenance revisions repeat every 30 days until 2028-12-31.
- Due work includes every incomplete revision whose date is on or before today.
- Completing a revision removes its dismissal marker.
- Existing numeric `Date.now()` IDs must remain readable.
- New records may use UUID strings; the UI must support both numeric and string IDs.

## 4. Proposed Architecture

```text
You
  ↕ Apple Messages / Telegram / WhatsApp / RCS
Poke
  ↕ MCP Streamable HTTP + Bearer key
Cloud Run: study-tracker-mcp
  ↕ Firebase Admin SDK + service identity
Cloud Firestore
  ↕ Firebase browser SDK + onSnapshot
Study Tracker web app
```

### 4.1 Components

1. **Shared domain module**
   - Pure JavaScript query and mutation functions.
   - Used by the browser and MCP server.
   - Has no React, Firebase, or MCP dependencies.

2. **Web Firestore adapter**
   - Subscribes to `userData/default-user` with `onSnapshot`.
   - Applies local commands through Firestore transactions.
   - Removes broad state-driven whole-document autosaves.

3. **MCP server**
   - Node.js 24 LTS, ECMAScript modules.
   - Stable `@modelcontextprotocol/sdk` v1.29.0 pinned exactly during implementation.
   - Stateless Streamable HTTP endpoint at `/mcp`.
   - Express health endpoint at `/health` (Cloud Run reserves some paths ending in `z`).
   - Firebase Admin repository backed by Firestore transactions.

4. **Cloud Run deployment**
   - Public network reachability so Poke can call it.
   - Application-level Bearer key stored in Secret Manager.
   - Dedicated service account with the minimum required Firestore and secret permissions.
   - Scale-to-zero, maximum one instance for the personal workload.

5. **Poke integration and recipe**
   - Private custom MCP integration.
   - Recipe or automation that provides the daily behavior and natural-language usage policy.

### 4.2 Why Cloud Run

- It runs the standard Node/Express Streamable HTTP server without adapting it to a function runtime.
- It supports scale-to-zero for a low-volume personal integration.
- Firebase Admin can use Application Default Credentials through the Cloud Run service identity; no service-account key file is committed or uploaded.
- Secret Manager integrates directly with Cloud Run revisions.

### 4.3 Why stateless Streamable HTTP

- Remote MCP servers should use Streamable HTTP; stdio is for local child processes.
- All durable state is in Firestore, so resumable in-memory MCP sessions are unnecessary.
- Stateless requests work with Cloud Run restarts and scaling.
- The current Poke CLI documentation explicitly tunnels a local `/mcp` endpoint.
- Every POST constructs, connects, handles, and closes a fresh `McpServer` plus a fresh `StreamableHTTPServerTransport` with `sessionIdGenerator: undefined` and JSON response mode. Reusing one server across fresh transports is forbidden.
- Stateless GET and DELETE return HTTP 405.

Legacy `/sse` support is a compatibility fallback only. It is added only if the production Poke integration cannot initialize against `/mcp`, because carrying two transports increases session and shutdown complexity.

## 5. Data Model

### 5.1 Existing user document

Path: `userData/default-user`

```javascript
{
  subjects: Subject[],
  dismissedRevisions: string[],
  schemaVersion: 1,
  dataVersion: number,
  lastUpdated: Timestamp,
  lastUpdatedBy: "web" | "poke-mcp" | "restore"
}
```

`schemaVersion`, `dataVersion`, and `lastUpdatedBy` are additive. Existing data remains valid when these fields are absent; readers default them to `1`, `0`, and `unknown` respectively.

Before every study-state transaction, encode the proposed JSON state and reject writes at a conservative `850,000` bytes with `STATE_TOO_LARGE`; emit a warning at `750,000` bytes. Reaching the warning threshold triggers a separate migration plan that moves sessions/revisions into subcollections before feature work continues.

### 5.2 Subject and nested records

```javascript
Subject = {
  id: string | number,
  name: string,
  level: "A1" | "A2",
  chapters: Chapter[],
  pastPapers: PastPaper[],
  studySessions: StudySession[]
}

Chapter = {
  id: string | number,
  name: string,
  topicalsCompleted: boolean
}

StudySession = {
  id: string | number,
  chapterName: string,
  studyDate: "YYYY-MM-DD",
  revisions: Revision[],
  lastRevisionCompleted: number
}

Revision = {
  id: string,
  date: "YYYY-MM-DD",
  cycle: string,
  completed: boolean
}

PastPaper = {
  id: string | number,
  session: string,
  year: number,
  paperNumber: string | number,
  score: string | number,
  hardChapters: Array<{
    chapterId?: string | number,
    chapterName: string,
    questionNumbers: string[]
  }>
}
```

Legacy past papers may store `hardChapters` as a free-form string. Normalization and reads must preserve and interpret that form; new writes use the structured array. Chapter IDs in structured `hardChapters` preserve their original string/number type and never pass through `parseInt`, because new records use UUID strings.

### 5.3 Learning log

Path: `userData/default-user/learningLogs/{logId}`

```javascript
{
  id: string,
  subjectId: string | number,
  subjectName: string,
  chapterId: string | number | null,
  chapterName: string | null,
  note: string,
  source: string | null,
  learnedAt: Timestamp,
  createdAt: Timestamp,
  updatedAt: Timestamp,
  createdBy: "web" | "poke-mcp"
}
```

Learning logs are separate documents to avoid unbounded growth of the already-large user document and to allow date/query pagination.

Firestore does not provide arbitrary substring full-text search. Subject/chapter/date filters run in Firestore; free-text note search then performs a case-insensitive substring filter over a bounded newest-first scan of at most 500 matching documents per call, returning at most 100. Results report `scanTruncated` and an opaque `nextCursor`; callers can continue scanning older candidate pages explicitly. A dedicated search service is intentionally out of scope for this personal dataset.

### 5.4 MCP audit log

Path: `userData/default-user/mcpAudit/{auditId}`

```javascript
{
  tool: string,
  argumentsSummary: object,
  resultSummary: object,
  pokeUserId: string | null,
  requestId: string,
  status: "success" | "error",
  createdAt: Timestamp
}
```

The audit log is for debugging and recovery, not analytics. It must omit the Bearer key and may truncate long learning notes.

### 5.5 MCP idempotency records

Path: `userData/default-user/mcpIdempotency/{keyHash}`

```javascript
{
  keyHash: string,
  tool: string,
  inputHash: string,
  result: object,
  createdAt: Timestamp,
  expiresAt: Timestamp
}
```

Every mutation tool requires an `idempotencyKey` representing one user intent. The server hashes the key before using it as a document ID. The command mutation, audit entry, and idempotency result commit atomically. Reusing the same key and same normalized input returns the stored result without a second write; reusing it with different input returns `CONFLICT`.

## 6. Synchronization and Consistency

### 6.1 Shared command model

Every study-data mutation is represented as a pure command against a current state object. Examples:

```javascript
{ type: "subject.add", name: "Physics", level: "A2", id: "..." }
{ type: "chapter.setCompleted", subjectId: 123, chapterId: 456, completed: true }
{ type: "session.add", subjectId: 123, chapterId: 456, studyDate: "2026-07-15", id: "..." }
{ type: "revision.setCompleted", subjectId: 123, sessionId: 789, revisionId: "rev-1", completed: true }
```

`applyStudyCommand(currentState, command)` returns a new state and a compact mutation result. It throws typed domain errors for missing, ambiguous, duplicate, or invalid records.

### 6.2 Firestore transaction behavior

Both browser and server adapters must:

1. begin a Firestore transaction;
2. read `userData/default-user`;
3. normalize missing arrays and metadata;
4. apply one domain command to the latest document state;
5. create an atomic pre-change backup for destructive or bulk mutations;
6. write the new state with `dataVersion + 1`, timestamp, and source; and
7. commit or fail as one unit.

Firestore retries a transaction when the document changes concurrently, so commands are applied to current state instead of overwriting with a stale browser array.

Full restore/import uses one separate transactional `replaceUserData`: read the latest document, create the pre-restore backup in the existing schema, replace subjects and dismissals, increment version/metadata, and commit together. There is no split backup followed by sequential field writes.

### 6.3 Browser realtime behavior

- `subscribeToUserData` owns the authoritative `subjects` and `dismissedRevisions` state.
- The broad `useEffect` autosave handlers are removed.
- UI event handlers execute commands and wait for the snapshot to update state.
- `selectedSubject` becomes `selectedSubjectId`; the selected object is derived from the current `subjects` array so remote changes never leave a stale duplicate object in state.
- Calendar modal state stores only the selected date/day identity; studies and revisions are derived from current subjects so an open modal updates after Poke writes.
- Read-only localStorage fallback may remain for initial rendering when Firestore cannot be reached, but offline writes are explicitly out of scope.

## 7. MCP Tool Contract

All tools return both concise text and structured JSON. Mutating tools return the affected IDs, the final state relevant to the operation, and `dataVersion`. Dates use `YYYY-MM-DD`; “today” is calculated in `Asia/Colombo`, never by slicing a UTC ISO timestamp.

### 7.1 Read tools

| Tool | Inputs | Behavior |
|---|---|---|
| `get_today` | optional `date` | All incomplete overdue revisions, due-today revisions, and same-day sessions across subjects |
| `list_subjects` | optional `level` | IDs, names, levels, chapter progress, average paper score, due count |
| `get_subject` | `subject` ID or exact name | Full subject summary, chapters, sessions, revisions, papers |
| `get_calendar` | `startDate`, `endDate`, optional `subject` | Study and revision events in inclusive date range; maximum 93 days |
| `search_learning_logs` | optional query/subject/chapter/date range/cursor, `limit` | Newest matching learning notes; default 20, maximum 100, bounded scan maximum 500 per call |

### 7.2 Study-data mutation tools

| Tool | Inputs | Behavior |
|---|---|---|
| `add_subject` | `name`, `level` | Creates a subject with empty child arrays |
| `delete_subject` | `subject`, `confirmName` | Deletes exact subject after matching confirmation; atomic backup |
| `set_subject_level` | `subject`, `level` | Sets A1/A2 |
| `add_chapter` | `subject`, `name` | Adds unique chapter |
| `delete_chapter` | `subject`, `chapter`, `confirmName` | Deletes exact chapter; does not silently delete sessions; error if referenced unless `deleteRelatedSessions=true` |
| `set_chapter_completed` | `subject`, `chapter`, `completed` | Explicit set, never toggle |
| `reorder_chapters` | `subject`, `chapterIds` | Requires every current chapter ID exactly once |
| `add_study_session` | `subject`, `chapter`, optional `studyDate` | Defaults date to Colombo today; generates the canonical revision schedule |
| `delete_study_session` | `subject`, `sessionId` | Deletes one session and its dismissal markers; atomic backup |
| `set_revision_completed` | `subject`, `sessionId`, `revisionId`, `completed` | Explicit set and dismissal cleanup |
| `complete_overdue_revisions` | `subject`, `confirmSubject` | Completes all revisions before Colombo today; atomic backup |
| `dismiss_overdue_revisions` | `subject` | Adds current overdue revision markers |
| `record_past_paper` | subject and paper fields | Adds paper and structured difficult chapters |
| `delete_past_paper` | `subject`, `paperId` | Deletes one paper; atomic backup |

### 7.3 Learning-log mutation tools

| Tool | Inputs | Behavior |
|---|---|---|
| `log_learning` | `subject`, optional `chapter`, `note`, optional `source`, optional `learnedAt` | Creates a note, resolving current subject/chapter IDs |
| `update_learning_log` | `logId` plus changed fields | Updates an existing note without changing creator metadata |
| `delete_learning_log` | `logId` | Deletes one note and records its prior value in the audit entry |

### 7.4 Resolution and ambiguity rules

- IDs always win over names.
- Names match trimmed, case-insensitive exact values.
- Partial/fuzzy matches are never used for writes.
- A missing or ambiguous record returns a typed error with candidates.
- Write tools use explicit boolean states instead of toggle semantics, making retries idempotent.
- Every mutation requires an `idempotencyKey`; create/delete/bulk retries return the first committed result instead of repeating the operation.
- Exact-state setters already in the requested state return `changed: false` without incrementing `dataVersion`.
- Add tools reject duplicate subject/chapter names within their scope.
- MCP handlers never invent subjects or chapters to satisfy another command.
- `get_today` never hides dismissed overdue work. Each overdue item includes `dismissed: true|false`; dismissal only affects warning presentation, matching current app semantics.
- Deleting a session, subject, or chapter with related sessions removes all corresponding `${sessionId}-${revisionIndex}` markers. Revision tools resolve `revisionId` to its session-local index before dismissal cleanup.

## 8. Error Contract

Tool errors use stable codes in structured output:

| Code | Meaning |
|---|---|
| `UNAUTHENTICATED` | Missing or invalid Bearer key |
| `INVALID_ARGUMENT` | Schema, date, range, score, or confirmation error |
| `NOT_FOUND` | Requested record does not exist |
| `AMBIGUOUS_MATCH` | Name maps to more than one record |
| `ALREADY_EXISTS` | Duplicate add request |
| `CONFLICT` | Referenced data prevents deletion or transaction cannot apply command |
| `DEPENDENCY_UNAVAILABLE` | Firestore unavailable |
| `STATE_TOO_LARGE` | Proposed nested user document exceeds the conservative size guard |
| `INTERNAL` | Unexpected server failure with request ID |

User-facing text is short and actionable. Stack traces remain in Cloud Run logs and are never returned to Poke.

## 9. Authentication and Configuration

The owner has accepted a simple personal security model. The minimum boundary remains:

- Poke sends `Authorization: Bearer <MCP_API_KEY>`.
- Cloud Run is network-public because Poke cannot present a Google IAM identity token.
- Middleware compares the configured key before any Firestore or MCP work.
- `/health` is the only unauthenticated route.
- `X-Poke-User-Id` is captured for audit but does not select the Firestore user.
- Every accepted request maps to `FIRESTORE_USER_ID=default-user`.

Environment variables:

```text
PORT=8080
GOOGLE_CLOUD_PROJECT=study-tracker-56d8c
FIRESTORE_USER_ID=default-user
STUDY_TIME_ZONE=Asia/Colombo
MCP_API_KEY=<Secret Manager reference>
LOG_LEVEL=info
```

The API key must never appear in source, `.env.example` values, logs, tests, Recipe prose, or a prefilled URL committed to the repository.

## 10. Backup and Recovery

- Single-record completion/add commands are transaction-safe and audited.
- Deletes and bulk completion create a pre-change backup in the existing backup subcollection as part of the same transaction.
- Existing backup/restore UI remains the recovery path for study data.
- Learning-log update/delete audit entries retain the prior record summary; full learning-log backup/restore UI is deferred.
- Before the first production MCP write, create and export a manual backup through the web app.

## 11. Poke Recipe Configuration

### 11.1 Integration

- Name: `Study Tracker`
- URL: `https://<cloud-run-host>/mcp`
- API key: the generated `MCP_API_KEY`
- Visibility: private/personal

### 11.2 Recipe and scheduling evidence gate

- Name: `Daily Study Companion`
- Required integration: `Study Tracker`
- First-message instruction:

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

Poke Recipes officially bundle required integrations and starting behavior; the cited documentation does not define dedicated Recipe schedule/time-zone fields. After installing the Recipe, explicitly send the scheduling instruction to Poke, then inspect the created automation and record its identifier, enabled state, `07:00` time, and `Asia/Colombo` time zone. The automation is not accepted merely because the instruction exists as Recipe prose.

### 11.3 Deterministic-schedule fallback

If Poke does not create an inspectable recurring automation when explicitly instructed, implement the documented fallback immediately: Cloud Scheduler triggers a small authenticated endpoint, which sends a structured instruction through the Poke inbound API. Store the second Poke API key in Secret Manager. A silent, unverifiable schedule is not an acceptable rollout state.

## 12. Testing Strategy

### 12.1 Pure domain tests

- state normalization for missing legacy fields;
- Colombo date calculation around UTC day boundaries;
- revision schedule generation including leap dates and the 2028 cutoff;
- due/overdue/today queries across all subjects;
- each command’s happy path and typed errors;
- numeric legacy IDs and new UUID IDs;
- idempotent explicit completion operations;
- legacy string `hardChapters`, UUID chapter IDs, and no `parseInt` coercion;
- dismissal cleanup for subject/chapter/session deletion;
- state-size warning and rejection thresholds;
- deletion reference/conflict behavior.

### 12.2 Repository tests

- in-memory repository for fast MCP handler tests;
- Firestore Emulator tests for transaction retries, backup atomicity, learning-log queries, and concurrent browser/MCP commands;
- committed-write/response-loss replay using stored idempotency results;
- injected restore failures proving backup and replacement cannot partially commit;
- no production Firestore writes in automated tests.

### 12.3 Protocol tests

- initialize and list tools through MCP Streamable HTTP;
- call representative read/write tools;
- malformed JSON-RPC and invalid Zod input;
- missing/wrong/correct Bearer key;
- request audit creation;
- GET/DELETE return 405 for the stateless JSON server;
- sequential and concurrent POSTs, each using a fresh MCP server and transport;
- graceful shutdown.

### 12.4 End-to-end acceptance

1. Open web app and select a subject.
2. Ask Poke to add a study session.
3. Confirm it appears without refreshing and the selected subject stays valid.
4. Ask Poke what is due; verify the new schedule is reflected.
5. Mark one returned revision complete through Poke; verify the web checkbox updates.
6. Log a learned note; verify it appears in the Learning Log view and search returns it.
7. Trigger a destructive operation with an invalid confirmation; verify no write.
8. Trigger it correctly; verify backup and audit records.
9. Confirm the 07:00 automation calls the integration and sends the expected ordering.

## 13. Deployment and Observability

- Container listens on Cloud Run’s `PORT`.
- Multi-stage Docker build uses a pinned Node 24 LTS slim patch/digest.
- `/health` reports process health only, not private data.
- Structured JSON logs include request ID, tool, latency, result status, and Poke user ID when present.
- Logs exclude authorization and full learning-note content.
- Cloud Run settings: min instances 0, max instances 1, concurrency 20, timeout 60 seconds, 512 MiB memory.
- Deploy to a region selected after checking the Firestore database location; use the nearest compatible Cloud Run region rather than hard-coding one in the source.
- Rollback uses `gcloud run services update-traffic` to send 100% traffic to the prior healthy revision.

## 14. Rollout Phases

1. Characterization and shared domain extraction.
2. Transactional web persistence and realtime sync.
3. Learning Log storage and web view.
4. MCP scaffold and authenticated protocol endpoint.
5. Read tools.
6. Write tools, backups, and audit.
7. Emulator and end-to-end local testing.
8. Production web app plus Firestore rules/index deployment and verification.
9. Cloud Run deployment.
10. Poke integration plus explicit automation creation/inspection.
11. Scheduled-run observation and final acceptance.

Read tools may be connected to Poke before write tools. Write tools must not be enabled against production until realtime browser synchronization has passed its tests.

## 15. Out of Scope

- Multi-user authentication or public Recipe distribution.
- OAuth or Dynamic Client Registration.
- Browser automation that clicks the web UI.
- MCP resources, prompts, sampling, or experimental tasks.
- AI-generated study advice inside the server; Poke already provides reasoning and prose.
- Replacing Firebase with another database.
- Normalizing every nested subject record into separate collections.
- Full offline-write support.
- Exposing restore, import, export, reset-all-data, or backup deletion to Poke.
- Automatic legacy `/sse` endpoint unless the `/mcp` compatibility gate fails.

## 16. Key Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Open tab overwrites Poke | Remove autosave; use transactions + realtime snapshot |
| Poke chooses wrong record | Exact name/ID resolution, ambiguity errors, structured IDs |
| Retried tool toggles twice | Explicit `completed: true/false`, no toggle tools |
| UTC date produces wrong “today” | Server-side `Asia/Colombo` calendar helper |
| Retried create/delete duplicates work | Required idempotency keys with atomically stored results |
| Large nested Firestore document | 750 KB warning, 850 KB rejection, then migration plan |
| Accidental destructive chat command | Confirmation fields and atomic pre-change backups |
| Cloud Run cold start | Accept for personal use; only add min instance if observed latency is unacceptable |
| MCP SDK churn | Pin stable v1.29.0; review v2 only after stable release and Poke compatibility |
| Recipe prose does not create a schedule | Explicitly create and inspect automation; use inbound API fallback if unavailable |
| Existing code has no tests | Characterization tests precede extraction and MCP writes |

## 17. Acceptance Criteria

- Poke discovers every documented tool from the deployed `/mcp` URL.
- Wrong or absent API key cannot read or write Firestore.
- `get_today` matches the web app for the same Colombo date.
- Every supported web study mutation has an equivalent MCP operation except explicitly excluded backup/restore operations.
- Poke writes appear in an already-open web app without refresh.
- Concurrent web and MCP commands do not silently overwrite each other.
- Replaying a mutation with the same idempotency key does not apply it twice.
- Learning notes can be created, searched, updated, deleted, and viewed in the web app.
- Destructive/bulk MCP tools require confirmation and create recovery evidence.
- Automated tests do not touch production Firestore.
- Cloud Run can be rolled back without a database migration rollback.
- The refactored production web app and Firestore rules/indexes are deployed with independent rollback instructions.
- A private Poke automation delivers the 07:00 daily briefing.

## 18. Research Sources

- [Poke MCP Servers](https://poke.com/docs/mcp-servers) — integration URL, API-key forwarding, `X-Poke-User-Id`, local tunnel.
- [Poke Creating Recipes](https://poke.com/docs/creating-recipes) — Kitchen, required integrations, onboarding context, first-message behavior.
- [Poke Managing Integrations](https://poke.com/docs/managing-integrations) — Recipes as integration starting behavior, including morning summaries.
- [MCP TypeScript SDK v1 package](https://www.npmjs.com/package/@modelcontextprotocol/sdk) — current stable v1 release and Streamable HTTP support.
- [MCP TypeScript SDK repository](https://github.com/modelcontextprotocol/typescript-sdk) — v2 pre-release status and production recommendation to remain on v1.x.
- [MCP transport specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) — Streamable HTTP endpoint and transport security requirements.
- [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions) — retry and atomicity behavior.
- [Firebase Admin setup](https://firebase.google.com/docs/admin/setup) — Application Default Credentials in Google-hosted environments.
- [Cloud Run service identity](https://docs.cloud.google.com/run/docs/securing/service-identity) — ADC and service-account access to Firestore.
- [Cloud Run secrets](https://docs.cloud.google.com/run/docs/configuring/services/secrets) — Secret Manager injection and required permissions.
- [Node.js release schedule](https://nodejs.org/en/about/previous-releases) — Node 20 EOL and Node 24 LTS status on the design date.
- [Firestore Emulator connection](https://firebase.google.com/docs/emulator-suite/connect_firestore) — explicit Web SDK emulator routing and demo-project isolation.
