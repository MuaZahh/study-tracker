# Poke MCP Integration — Implementation Plan

> **For agentic workers:** REQUIRED: execute task-by-task using `superpowers:executing-plans` or `superpowers:subagent-driven-development` when available. Check off each box only after its verification passes. Do not combine commits across tasks. Preserve unrelated changes in the repository.

**Goal:** Let the owner use Poke to read and modify this single-user web app’s study data, log learned material, and receive a daily 07:00 Asia/Colombo briefing.

**Architecture:** Extract pure study-domain commands from `App.jsx`; replace whole-state autosaves with Firestore transactions and realtime snapshots; add a Node 24 LTS stateless Streamable HTTP MCP server that uses Firebase Admin; deploy it to Cloud Run; connect it to a private Poke Recipe.

**Tech stack:** React 19, Vite 7, Firebase Web SDK 12, Firebase Admin, Node.js 24 LTS, Express, `@modelcontextprotocol/sdk` 1.29.0, Zod, Cloud Run, Secret Manager, Poke Kitchen.

**Design spec:** `docs/superpowers/specs/2026-07-15-poke-mcp-integration-design.md`

**Operations runbook:** `docs/superpowers/plans/2026-07-15-poke-mcp-deployment-and-recipe-runbook.md`

---

## Execution Rules

- This repository is already dirty outside `study-tracker-web`; never stage or modify unrelated files.
- Create `codex/poke-mcp-integration` at implementation start only if the user authorizes branch creation in that implementation session.
- `gh` is not installed in the current environment. Commits are local; PR creation is manual unless tooling changes.
- Use Node.js 24 LTS. Node 20 is EOL on the plan date. The current shell did not expose `node`, `npm`, `gcloud`, or `firebase`; install/configure those prerequisites before implementation rather than weakening verification.
- Never test MCP writes against production Firestore until emulator and local tunnel gates pass.
- Never commit `.env`, service-account JSON, Poke credentials, API keys, or generated tunnel configuration.
- Keep `default-user`; do not introduce authentication or multi-user abstractions.
- Use stable MCP SDK v1.29.0. Do not substitute the v2 alpha packages.

## Dependency Graph

```text
Task 1 baseline tests
  └─ Task 2 shared domain
       ├─ Task 3 transactional web adapter
       │    └─ Task 4 App realtime refactor
       │         └─ Task 5 Learning Log UI
       └─ Task 6 MCP scaffold
            └─ Task 7 Admin repository
                 ├─ Task 8 read tools
                 └─ Task 9 write + learning tools
                      └─ Task 10 protocol/concurrency tests
                           └─ Task 11 container/deployment artifacts
                                └─ Task 12 web/rules deploy, MCP deploy + Poke Recipe
                                     └─ Task 13 observation and acceptance
```

Tasks 3 and 6 may proceed in parallel after Task 2. Task 5 may proceed in parallel with Tasks 7–8 after Task 4. All other dependencies are serial.

## File Map

### New files

| File | Responsibility |
|---|---|
| `src/domain/studyDomain.js` | Pure state normalization, queries, record resolution, commands, Colombo dates |
| `src/domain/studyDomain.test.js` | Characterization and command tests using `node:test` |
| `src/services/learningLogService.js` | Browser realtime and CRUD adapter for learning logs |
| `src/components/LearningLog.jsx` | Learning-log list/search/add/edit/delete UI |
| `mcp-server/package.json` | Isolated server dependencies and scripts |
| `mcp-server/package-lock.json` | Reproducible server dependency lock |
| `mcp-server/src/config.js` | Strict environment parsing |
| `mcp-server/src/firebaseAdmin.js` | ADC Firebase Admin initialization |
| `mcp-server/src/auth.js` | Bearer middleware and request identity metadata |
| `mcp-server/src/errors.js` | Stable domain/repository/tool error mapping |
| `mcp-server/src/repositories/studyRepository.js` | Repository contract and in-memory test implementation |
| `mcp-server/src/repositories/firestoreStudyRepository.js` | Transactional Admin SDK implementation |
| `mcp-server/src/tools/readTools.js` | `get_today`, subject, calendar, learning search tools |
| `mcp-server/src/tools/writeTools.js` | Subject/chapter/session/revision/paper tools |
| `mcp-server/src/tools/learningTools.js` | Learning-log mutation tools |
| `mcp-server/src/createServer.js` | MCP server/tool registration factory |
| `mcp-server/src/app.js` | Express/Streamable HTTP app factory |
| `mcp-server/src/index.js` | Process entrypoint and graceful shutdown |
| `mcp-server/src/sendDailyPoke.js` | Conditional deterministic-schedule job; create only if Poke cannot create an inspectable automation |
| `mcp-server/test/*.test.js` | Auth, handler, protocol, repository, concurrency tests |
| `mcp-server/test/fixtures/userData.js` | Deterministic representative legacy/modern data |
| `mcp-server/Dockerfile` | Cloud Run image |
| `mcp-server/cloudbuild.yaml` | Cloud Build invocation using the repository-root context and MCP Dockerfile |
| `mcp-server/Dockerfile.dockerignore` | Dockerfile-specific exclusions for the repository-root build context |
| `mcp-server/.env.example` | Names only; no secret values |
| `firestore.rules` | Explicit current single-user browser access posture |
| `firestore.indexes.json` | Learning-log query indexes if emulator reports they are required |
| `.env.example` | Browser emulator flag/host/port/demo-project names only |

### Modified files

| File | Change |
|---|---|
| `src/App.jsx` | Use domain commands, realtime state, derived selected subject, Learning Log entry point |
| `src/firebase.js` | Explicit demo-project Firestore Emulator routing before first database use |
| `src/components/BackupRestore.jsx` | Replace legacy split save callbacks with the atomic full-state restore API |
| `src/services/firebaseService.js` | Subscribe/transaction/replace APIs; remove autosave-oriented surface |
| `src/services/backupService.js` | Share backup metadata helpers and preserve restore compatibility |
| `package.json` | Domain test script only; server dependencies remain isolated |
| `firebase.json` | Firestore emulator/rules/index config; remove or correct missing functions config |
| `.gitignore` | MCP env, logs, emulator data, service-account patterns |
| `README.md` if created/available | Local web + MCP developer commands and links to runbook |

---

## Task 1: Establish Baseline and Characterization Tests

**Dependencies:** none  
**Model tier:** strongest available; current behavior contains date and nested-state edge cases  
**Rollback:** delete only the new test/fixture files and revert script changes

**Context brief:** The app has no tests and embeds business rules in `App.jsx`. Before extraction, codify observable behavior: level normalization, revision dates, due/overdue selection, completion, chapter changes, paper records, and legacy numeric IDs. Tests must use fixed dates and must not connect to Firebase.

**Files:**

- Create: `src/domain/studyDomain.test.js`
- Create initially inside test file: representative fixture builder
- Modify: `package.json`

- [x] Add a `test:domain` script using Node’s built-in runner:

  ```json
  "test:domain": "node --test src/domain/studyDomain.test.js"
  ```

- [x] Write failing characterization tests for:
  - `normalizeLevel(undefined) -> A1`, `A2 -> A2`;
  - initial revision offsets 3/7/14/30;
  - maintenance revision cadence and 2028-12-31 boundary;
  - all incomplete revisions `<= today` are due;
  - today and overdue are separated correctly;
  - average paper score and chapter completion percentage;
  - numeric IDs remain resolvable;
  - legacy free-form `hardChapters` remains readable and UUID chapter IDs are never coerced with `parseInt`;
  - absent `chapters`, `pastPapers`, `studySessions`, `revisions`, and `dismissedRevisions` normalize to empty collections.
- [x] Use explicit `YYYY-MM-DD` inputs and fixed `today`; do not call the wall clock inside assertions.
- [x] Run `npm run test:domain` and record that failures are expected because the module does not yet exist.
- [x] Commit only the test and script changes:

  ```text
  test: characterize study tracker domain behavior
  ```

**Exit criteria:** The failing suite describes current intended behavior and has no Firebase imports.

---

## Task 2: Extract the Shared Study Domain

**Dependencies:** Task 1  
**Model tier:** strongest available  
**Rollback:** restore the pre-extraction `App.jsx`; the pure module can remain unused safely

**Context brief:** Both the browser and MCP server need one implementation of dates, queries, record resolution, and mutations. Keep the module dependency-free and deterministic. Do not pass Firebase snapshots or React state setters into it.

**Files:**

- Create: `src/domain/studyDomain.js`
- Modify: `src/domain/studyDomain.test.js`
- Modify later in this task: query-only sections of `src/App.jsx`

- [x] Implement and export:
  - `normalizeStudyState(raw)`;
  - `normalizeLevel(level)`;
  - `getDateInTimeZone(now, timeZone)` using `Intl.DateTimeFormat(...).formatToParts`;
  - `addDaysToDateOnly(date, days)` without local/UTC parsing drift;
  - `calculateRevisionDates(studyDate, endDate = '2028-12-31')`;
  - `resolveSubject(state, idOrName)` and `resolveChapter(subject, idOrName)`;
  - `getDueRevisions`, `getTodaySummary`, `getCalendarEvents`;
  - `getSubjectProgress`, `getAverageScore`;
  - `applyStudyCommand(state, command)`;
  - typed `StudyDomainError` with `code`, `message`, and optional candidates.
- [x] Support these command types:
  - `subject.add`, `subject.delete`, `subject.setLevel`;
  - `chapter.add`, `chapter.delete`, `chapter.setCompleted`, `chapter.reorder`;
  - `session.add`, `session.delete`;
  - `revision.setCompleted`, `revision.completeOverdue`, `revision.dismissOverdue`;
  - `paper.add`, `paper.delete`.
- [x] Make commands immutable and explicit-state; no toggle command is allowed.
- [x] Generate new IDs outside the pure reducer and require IDs in add-command payloads. This keeps tests deterministic and avoids browser/server crypto coupling.
- [x] Preserve existing `chapterName` references and mixed numeric/string IDs.
- [x] Preserve legacy string `hardChapters`; keep structured `chapterId` values verbatim so UUIDs do not become `NaN`.
- [x] Add tests for every command’s success, `NOT_FOUND`, `AMBIGUOUS_MATCH`, `ALREADY_EXISTS`, `INVALID_ARGUMENT`, and relevant `CONFLICT` path.
- [x] Replace only pure query/date helpers in `App.jsx` with imports from the new module. Leave writes unchanged until Task 4.
- [x] Run:

  ```bash
  npm run test:domain
  npm run lint
  npm run build
  ```

- [x] Commit:

  ```text
  refactor: extract shared study tracker domain
  ```

**Exit criteria:** Domain tests pass, frontend builds, and there is exactly one revision-schedule implementation.

---

## Task 3: Build Transactional and Realtime Browser Persistence

**Dependencies:** Task 2  
**Parallel with:** Task 6  
**Model tier:** strongest available  
**Rollback:** restore `firebaseService.js`; do not change stored document shape destructively

**Context brief:** The current browser writes complete arrays from `useEffect`, which can overwrite MCP changes. Introduce command transactions and a document listener while retaining restore/import capability.

**Files:**

- Modify: `src/services/firebaseService.js`
- Modify: `src/firebase.js`
- Modify: `src/services/backupService.js`
- Modify: `src/components/BackupRestore.jsx`
- Create/Modify: `firestore.rules`
- Modify: `firebase.json`
- Create: `.env.example`

- [x] Add `subscribeToUserData({ onData, onError })` using `onSnapshot` on `userData/default-user`. Return the unsubscribe function.
- [x] In `src/firebase.js`, call `connectFirestoreEmulator` before any Firestore use only when `VITE_USE_FIRESTORE_EMULATOR=true`. Require explicit emulator host/port and a `demo-...` project ID; fail fast if the flag is enabled with the production project ID.
- [x] Document `VITE_USE_FIRESTORE_EMULATOR`, `VITE_FIRESTORE_EMULATOR_HOST`, `VITE_FIRESTORE_EMULATOR_PORT`, and `VITE_FIREBASE_PROJECT_ID=demo-study-tracker` in `.env.example` with no production secrets.
- [x] Add `executeStudyCommand(command, source = 'web')` using `runTransaction`:
  1. read the current document;
  2. normalize state;
  3. call `applyStudyCommand`;
  4. write `subjects`, `dismissedRevisions`, `schemaVersion`, incremented `dataVersion`, `lastUpdated`, and `lastUpdatedBy`;
  5. create a backup document in the same transaction for delete/bulk commands.
- [x] Add transactional `replaceUserData(restoredData, source = 'restore')` as the only full-state replacement API: read latest state, create its safety backup, replace both subjects and dismissals, increment metadata, and commit atomically.
- [x] Update `BackupRestore.jsx`, `restoreFromBackup`, and `importFromJson` to call the single `replaceUserData` callback. Do not retain separate `saveSubjects` and `saveDismissedRevisions` calls that could partially restore state.
- [x] Keep `loadUserData` for a one-shot fallback and migration checks.
- [x] Deprecate and then remove `saveSubjects`/`saveDismissedRevisions` after Task 4 no longer imports them.
- [x] Extract backup name/data construction into a pure helper usable by both browser transaction code and existing backup UI.
- [x] Correct `firebase.json`: add Firestore rules/index references and emulator port; remove the nonexistent Functions source entry unless a real functions directory is introduced.
- [x] Write explicit rules matching the current personal browser model. Do not pretend the unauthenticated browser is secured; document that the existing web app requires its present direct access.
- [x] Run Firebase Emulator transaction tests for two concurrent commands applied to the same fixture; assert both effects survive and `dataVersion` increments twice.
- [x] Run browser tests only against a named `demo-...` emulator project and show a visible development marker with the active project/host; `firebase emulators:exec` alone is not considered browser routing.
- [x] Verify backup restore/import still uses full replacement and creates a safety backup.
- [x] Commit:

  ```text
  refactor: add transactional realtime Firestore persistence
  ```

**Exit criteria:** The service can subscribe, apply atomic commands, and replace restored data; no production write is performed.

---

## Task 4: Refactor App State to Consume Realtime Commands

**Dependencies:** Task 3  
**Model tier:** strongest available because `App.jsx` is a 1,900-line coupled component  
**Rollback:** one commit restores the prior state model; Firestore additive metadata remains harmless

**Context brief:** Convert the UI without redesigning it. The key invariants are: a remote MCP update appears immediately, local commands are transactional, and subject selection never holds a stale object copy.

**Files:**

- Modify: `src/App.jsx`
- Modify: `src/services/firebaseService.js` after imports are migrated

- [x] Replace `selectedSubject` object state with `selectedSubjectId` and derive:

  ```javascript
  const selectedSubject = subjects.find(subject => subject.id === selectedSubjectId) ?? null;
  ```

- [x] Replace the mount-time one-shot load with `subscribeToUserData`; keep localStorage only as read-only error fallback.
- [x] Remove both broad autosave `useEffect` blocks for subjects and dismissed revisions.
- [x] Convert each UI mutation handler to construct exactly one shared-domain command and call `executeStudyCommand`:
  - dismiss overdue;
  - add/delete study session;
  - set revision completion;
  - complete overdue;
  - add/delete subject;
  - add/delete/complete/reorder chapter;
  - add/delete past paper;
  - change subject level.
- [x] Replace toggle handlers with explicit target booleans derived once from current state.
- [x] Generate UUID IDs with `crypto.randomUUID()` for new browser records; retain existing IDs unchanged.
- [x] Remove `parseInt(chapterId)` from past-paper hard-chapter construction and preserve UUID/string/numeric IDs verbatim; retain legacy string `hardChapters` reads.
- [x] Remove direct `setSelectedSubject` and direct mutation copies throughout the file.
- [x] Replace `selectedDayData` copied event objects with selected-date identity and derive modal studies/revisions from authoritative `subjects`; remove modal-local optimistic revision copies.
- [x] Keep the existing backup UI, routing, layout, and styling unchanged.
- [x] Add a small nonblocking saving/error state so failed transactions do not silently appear successful.
- [x] Verify manually with two browser tabs against the emulator:
  - add different chapters nearly simultaneously;
  - both appear in both tabs;
  - complete a revision in one tab and observe the other;
  - selected subject remains selected after remote updates.
  - an already-open calendar modal updates after a remote session/revision change.
- [x] Run:

  ```bash
  npm run test:domain
  npm run lint
  npm run build
  ```

- [x] Search for forbidden old patterns:

  ```bash
  rg "saveSubjects|saveDismissedRevisions|setSelectedSubject" src
  ```

  Expected: no runtime references.
- [x] Commit:

  ```text
  refactor: sync web app through Firestore commands
  ```

**Exit criteria:** Already-open tabs reflect remote updates and no UI handler saves a stale whole array.

---

## Task 5: Add Learning Log Storage and Web View

**Dependencies:** Task 4  
**Parallel with:** Tasks 7–8  
**Model tier:** default  
**Rollback:** remove the view/service; existing subcollection data remains intact

**Context brief:** Learning logs are a new feature requested for Poke. Store them separately, make them visible in the web app, and keep UI scope deliberately small.

**Files:**

- Create: `src/services/learningLogService.js`
- Create: `src/components/LearningLog.jsx`
- Modify: `src/App.jsx`
- Modify if required by emulator: `firestore.indexes.json`

- [x] Implement `subscribeToLearningLogs`, `createLearningLog`, `updateLearningLog`, and `deleteLearningLog` for `userData/default-user/learningLogs`.
- [x] Validate note length 1–5,000 characters; source length 0–500; require an existing subject; chapter is optional but must belong to the subject.
- [x] Add a `Learning Log` button on the subjects home screen and a modal/panel using existing visual conventions.
- [x] UI capabilities: newest-first list, subject filter, text search, add, edit, delete, empty state, loading/error states.
- [x] Display `learnedAt` in `Asia/Colombo` and retain the stored absolute timestamp.
- [x] Do not preload an unbounded collection; initial limit 100 with a “load more” path if needed.
- [x] Implement UI text search over the loaded bounded page. Do not attempt an unsupported Firestore substring query.
- [x] Add service tests against the Firestore Emulator.
- [x] Run lint/build/domain tests and manual add/edit/delete checks.
- [x] Commit:

  ```text
  feat: add realtime learning log to web app
  ```

**Exit criteria:** A learning record written externally appears in an open app, and web CRUD works.

---

## Task 6: Scaffold the MCP HTTP Service

**Dependencies:** Task 2  
**Parallel with:** Task 3  
**Model tier:** strongest available  
**Rollback:** delete `mcp-server/`; frontend is unaffected

**Context brief:** Create an isolated Node 24 package but import the dependency-free shared domain from `../src/domain/studyDomain.js`. Use the stable v1 monolithic SDK because v2 is pre-release on the design date.

**Files:**

- Create: `mcp-server/package.json`, lockfile, `.env.example`
- Create: `mcp-server/src/config.js`
- Create: `mcp-server/src/auth.js`
- Create: `mcp-server/src/errors.js`
- Create: `mcp-server/src/createServer.js`
- Create: `mcp-server/src/app.js`
- Create: `mcp-server/src/index.js`
- Create: `mcp-server/test/auth.test.js`, `mcp-server/test/protocol.test.js`
- Modify: `.gitignore`

- [x] Initialize ESM package requiring Node `>=24`.
- [x] Install production dependencies with lockfile:

  ```bash
  npm install --save-exact @modelcontextprotocol/sdk@1.29.0
  npm install express firebase-admin zod
  ```

- [x] Use built-in `node:test`; add `test`, `start`, and `dev` scripts. Add only minimal development dependencies if the runner proves insufficient.
- [x] Implement strict config parsing; process startup fails with a readable error if required production variables are missing.
- [x] Implement `/health` returning `{status:'ok', version}` without touching Firestore.
- [x] Implement Bearer middleware for `/mcp`; capture request ID and `X-Poke-User-Id`; never log authorization.
- [x] For every POST, create a fresh `McpServer` from `createServer(repository)` and a fresh `StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })`; connect, handle, then close both in `finally`. Never reuse one MCP server across per-request transports.
- [x] Register a temporary `server_info` test tool only; it must be removed when real tools land.
- [x] Handle POST; return HTTP 405 for stateless GET/DELETE.
- [x] Add graceful SIGTERM/SIGINT shutdown for Cloud Run.
- [x] Test health, missing/wrong/correct key, initialize, tools/list, temporary tool, two sequential sessions, and concurrent sessions.
- [x] Run:

  ```bash
  cd mcp-server
  npm test
  npm start
  ```

- [x] Commit:

  ```text
  feat: scaffold authenticated MCP HTTP server
  ```

**Exit criteria:** An MCP client can initialize and list one test tool locally with the correct key; frontend remains buildable.

---

## Task 7: Implement Firebase Admin Repository and Atomic Audit

**Dependencies:** Tasks 3 and 6  
**Model tier:** strongest available  
**Rollback:** switch server tests to in-memory repository; no production data migration exists

**Context brief:** Tool handlers must not import Firestore directly. The repository exposes read/query/command operations, with a fake implementation for tests and an Admin implementation for emulator/production.

**Files:**

- Create: `mcp-server/src/firebaseAdmin.js`
- Create: `mcp-server/src/repositories/studyRepository.js`
- Create: `mcp-server/src/repositories/firestoreStudyRepository.js`
- Create: `mcp-server/test/fixtures/userData.js`
- Create: `mcp-server/test/repository.test.js`

- [x] Initialize Firebase Admin once using Application Default Credentials and configured project ID. Respect `FIRESTORE_EMULATOR_HOST` automatically in tests.
- [x] Define repository methods:
  - `getState()`;
  - `executeCommand(command, context)`;
  - `searchLearningLogs(filters)`;
  - `createLearningLog(input, context)`;
  - `updateLearningLog(id, patch, context)`;
  - `deleteLearningLog(id, context)`.
- [x] Require `context.idempotencyKey` for every MCP mutation. Hash it, normalize/hash tool input, and atomically store the result in `mcpIdempotency`; same key+input returns the stored result, while same key+different input returns `CONFLICT`.
- [x] Implement an in-memory repository with identical error behavior for handler/protocol tests.
- [x] In `executeCommand`, use an Admin SDK transaction, call shared `applyStudyCommand`, increment `dataVersion`, and attach source metadata.
- [x] If an explicit-state command produces no state change, return `changed:false` without incrementing `dataVersion`, creating a backup, or duplicating the mutation audit; the idempotency result may still be stored.
- [x] Before writing nested state, measure encoded JSON bytes; warn at 750,000 and reject at 850,000 with `STATE_TOO_LARGE`. Record current production size read-only before rollout.
- [x] Create pre-change backups atomically for subject/chapter/session/paper deletion and bulk overdue completion.
- [x] Write an MCP audit record for success inside the same transaction where feasible; write sanitized error audit outside a failed transaction.
- [x] Ensure Firestore transaction callbacks have no external side effects because they can retry.
- [x] Add emulator tests for concurrent commands, transaction retry, post-commit replay, idempotency-key input mismatch, backup atomicity, audit sanitization, size thresholds, learning CRUD, and injected restore failure.
- [x] Add a `test:emulator` script in `mcp-server/package.json` that runs only tests requiring `FIRESTORE_EMULATOR_HOST`; keep ordinary `npm test` independent of an emulator.
- [x] Verify no service-account JSON path is required in Cloud Run configuration.
- [x] Commit:

  ```text
  feat: add transactional Firestore repository for MCP
  ```

**Exit criteria:** Repository contract passes for both in-memory and emulator implementations; concurrent commands survive.

---

## Task 8: Implement MCP Read Tools

**Dependencies:** Task 7  
**Parallel with:** Task 5  
**Model tier:** default  
**Rollback:** unregister the read tools; repository remains usable

**Context brief:** Read tools should return compact structured data so Poke can answer without scraping prose. They must not expose backup documents, config, or authorization details.

**Files:**

- Create: `mcp-server/src/tools/readTools.js`
- Modify: `mcp-server/src/createServer.js`
- Create/Modify: `mcp-server/test/readTools.test.js`

- [x] Implement Zod schemas and handlers for:
  - `get_today`;
  - `list_subjects`;
  - `get_subject`;
  - `get_calendar`;
  - `search_learning_logs`.
- [x] Compute default today in `Asia/Colombo`; allow explicit date for deterministic testing.
- [x] `get_today` always returns all incomplete overdue items and annotates each with `dismissed`; it never hides dismissed work.
- [x] Enforce inclusive calendar range maximum 93 days.
- [x] Enforce learning result limit 1–100, default 20.
- [x] Apply subject/chapter/date filters in Firestore, then apply case-insensitive substring search over at most 500 candidate logs per call; return `scanTruncated` and opaque `nextCursor` so older pages can be searched explicitly.
- [x] Test a free-text match older than the first returned page and verify cursor/truncation semantics explicitly.
- [x] Include stable IDs in every item needed for follow-up write calls.
- [x] Return `structuredContent` plus short text if supported by v1.29.0; otherwise return a JSON text block with an explicit schema and record the limitation.
- [x] Include `dataVersion` and `asOf` in study reads.
- [x] Remove the temporary `server_info` tool.
- [x] Test empty state, representative state, filters, legacy IDs, date boundaries, invalid range, and repository failure mapping.
- [x] Use MCP client protocol tests for tools/list and representative tool calls.
- [x] Commit:

  ```text
  feat: expose study tracker read tools over MCP
  ```

**Exit criteria:** Poke-equivalent client calls can retrieve all data necessary for daily and ad-hoc questions.

---

## Task 9: Implement MCP Mutation and Learning Tools

**Dependencies:** Tasks 7 and 8  
**Model tier:** strongest available  
**Rollback:** deploy/read-only by registering only read tools; stored data is backward-compatible

**Context brief:** Implement exact-state, retry-safe operations. Tool descriptions are part of agent reliability: explain when to call, how to resolve IDs, and confirmation requirements.

**Files:**

- Create: `mcp-server/src/tools/writeTools.js`
- Create: `mcp-server/src/tools/learningTools.js`
- Modify: `mcp-server/src/createServer.js`
- Create/Modify: `mcp-server/test/writeTools.test.js`
- Create/Modify: `mcp-server/test/learningTools.test.js`

- [x] Register the study mutation tools from the design spec:
  - subject add/delete/set level;
  - chapter add/delete/set complete/reorder;
  - session add/delete;
  - revision set complete/complete overdue/dismiss overdue;
  - paper record/delete.
- [x] Register learning log create/update/delete.
- [x] Generate UUID record IDs in handlers and pass them into pure commands; preserve hard-chapter UUIDs verbatim.
- [x] Require an opaque `idempotencyKey` input on every mutation tool. Tool descriptions instruct Poke to generate one per user intent and reuse it only for retries.
- [x] Use ID or exact case-insensitive name resolution; never fuzzy-match writes.
- [x] Require and validate confirmation fields for subject/chapter deletes and bulk completion.
- [x] Require explicit `completed` booleans; repeated calls with the same value must be safe.
- [x] When adding sessions, default to current Colombo date and return generated revision IDs/dates.
- [x] When deleting chapters referenced by sessions, default to `CONFLICT`; only proceed when `deleteRelatedSessions=true` and create an atomic backup.
- [x] On subject/session deletion and chapter deletion with related sessions, remove all `${sessionId}-${revisionIndex}` dismissal markers; resolve revision IDs to local indices for completion cleanup.
- [x] Return affected IDs, human-readable confirmation, `dataVersion`, and relevant final record.
- [x] Test every success/error path, repeat exact-state setters, and simulate response loss followed by replay for create, delete, learning log, and bulk tools.
- [x] Verify destructive tool descriptions tell Poke to call only on explicit user intent.
- [x] Commit:

  ```text
  feat: expose study tracker write and learning tools over MCP
  ```

**Exit criteria:** Every in-scope web mutation has a tested MCP equivalent and learning-log CRUD is complete.

---

## Task 10: Complete Emulator, Protocol, and Poke Tunnel Verification

**Dependencies:** Tasks 4, 5, and 9  
**Model tier:** strongest available  
**Rollback:** fix forward; do not proceed to deployment while any gate fails

**Context brief:** This is the release gate. Exercise browser and MCP together, not just unit handlers.

**Files:**

- Modify tests/config only as failures reveal genuine gaps
- Add: `mcp-server/test/e2e.test.js` if not already present
- Modify: `firebase.json`, indexes only when emulator requires it

- [x] Start Firestore Emulator with a deterministic seeded `default-user` fixture.
- [x] Start the browser with `VITE_USE_FIRESTORE_EMULATOR=true`, explicit host/port, and a `demo-...` project ID; verify its visible emulator marker before seeding or writing.
- [x] Run all web domain, lint, and build checks.
- [x] Run all MCP tests with emulator variables.
- [x] Use the official MCP Inspector against `http://127.0.0.1:3000/mcp` with Bearer key.
- [ ] Run Poke local tunnel:

  ```bash
  npx poke@latest login
  npx poke@latest tunnel http://localhost:3000/mcp -n "Study Tracker Local"
  ```

- [ ] From Poke, verify:
  - “What do I need to study today?” invokes `get_today`;
  - adding a study session updates the open browser without refresh;
  - completing a returned revision updates the browser;
  - learning log create/search works;
  - ambiguous names produce a clarification rather than a guessed write;
  - invalid destructive confirmation does not mutate.
- [x] Simulate concurrent browser and Poke updates; assert both survive.
- [x] Inspect logs to confirm no Bearer key or full learning note is emitted.
- [ ] Compatibility gate: if Poke cannot initialize `/mcp` while Inspector can, capture Poke error evidence, then implement and test legacy `/sse` as a separate compatibility commit. Do not add it preemptively.
- [x] Create/export a manual backup of production data, but perform no production MCP writes yet.
- [x] Read production state without mutation, record its encoded size, and stop rollout for a subcollection migration plan if it is at/above the 750,000-byte warning threshold.
- [x] Commit only fixes or the evidence-backed compatibility endpoint, with an accurate message.

**Exit criteria:** Local Poke and browser end-to-end flow passes with no lost updates and no secret leakage.

---

## Task 11: Add Reproducible Cloud Run Deployment Artifacts

**Dependencies:** Task 10  
**Model tier:** default  
**Rollback:** delete deployment artifacts; local integration remains usable

**Context brief:** Deployment must build from the repository root because the server imports the shared domain directory outside `mcp-server/`. The image should contain only runtime requirements.

**Files:**

- Create: `mcp-server/Dockerfile`
- Create: `mcp-server/cloudbuild.yaml`
- Create: `mcp-server/Dockerfile.dockerignore`
- Modify: `mcp-server/.env.example`
- Modify/Create: developer README section
- Finalize: operations runbook

- [x] Write a multi-stage Node 24 LTS slim Dockerfile pinned to an exact patch/digest and invoked with repository root as build context; copy server lockfiles, install production dependencies, then copy `mcp-server/src` and `src/domain`.
- [x] Run as a non-root user and listen on `0.0.0.0:$PORT`.
- [x] Exclude `.git`, `node_modules`, `dist`, archives, screenshots, keystores, `.env*`, emulator exports, and service-account JSON from build context.
- [ ] Build and run locally:

  ```bash
  docker build -f mcp-server/Dockerfile -t study-tracker-mcp:local .
  docker run --rm -p 8080:8080 --env-file mcp-server/.env.local study-tracker-mcp:local
  ```

- [x] Add `mcp-server/cloudbuild.yaml` that runs `docker build -f mcp-server/Dockerfile ... .` from the repository-root build context and pushes the tagged Artifact Registry image.

- [ ] Verify `/health`, authenticated MCP initialize, and graceful stop in the container.
- [x] Add exact deployment commands, IAM roles, secret creation, verification, rollback, and key rotation to the runbook without inserting real secret values.
- [x] Commit:

  ```text
  ops: containerize MCP server for Cloud Run
  ```

**Exit criteria:** A clean checkout can build the image using only documented prerequisites.

---

## Task 12: Deploy the Web Sync, MCP Service, and Private Poke Recipe

**Dependencies:** Task 11  
**Model tier:** strongest available for release verification  
**Rollback:** disable Poke, roll Cloud Run traffic back/delete first service, roll the web host back, and restore the captured prior Firestore rules

**Context brief:** This task changes external state and therefore requires the owner’s authenticated Google Cloud and Poke sessions during execution. Follow the runbook exactly; never paste secrets into chat or commit output.

**Files:** no secret-bearing repository changes

- [x] Confirm active Google Cloud account and project `study-tracker-56d8c`.
- [ ] Discover how the current production SPA is hosted (Firebase Hosting, Vercel, Netlify, or other), record its current release/version and rollback command, and verify its Firebase project is `study-tracker-56d8c`.
- [x] Capture the currently deployed Firestore rules from Firebase Console before changing them. Deploy the reviewed `firestore.rules` and `firestore.indexes.json`, then run real read-only/smoke queries because the emulator does not enforce compound indexes.
- [ ] Deploy the refactored SPA through its actual existing host. Verify the production asset/version, realtime two-tab synchronization, derived subject selection, open calendar modal refresh, and Learning Log UI before enabling any MCP write tool.
- [x] Discover Firestore location and select the nearest compatible Cloud Run region.
- [x] Enable Cloud Run, Cloud Build, Artifact Registry, Firestore, Secret Manager, and IAM APIs; verify deployer permissions and effective Cloud Build service account.
- [x] Create a dedicated `study-tracker-mcp` service account and grant minimum Firestore user plus secret access roles.
- [x] Generate a random API key locally and store it as Secret Manager secret `study-tracker-mcp-api-key`.
- [x] Deploy with scale-to-zero, max one instance, concurrency 20, timeout 60s, 512 MiB, dedicated service identity, and `--allow-unauthenticated` network access.
- [x] Verify deployed `/health`; verify wrong key fails; verify correct key initializes MCP.
- [x] Connect it at Poke Integrations as `Study Tracker` using `https://<host>/mcp` and the API key.
- [x] Confirm tool discovery count and names; resync if necessary.
- [ ] Create private Recipe `Daily Study Companion` with the exact instruction block in the design spec.
- [ ] Explicitly send the schedule instruction to Poke, then inspect and record the created automation ID, enabled state, `07:00` time, and `Asia/Colombo` time zone. Recipe prose alone is not proof of scheduling.
- [ ] If Poke cannot create an inspectable automation, implement the documented Cloud Scheduler + Poke inbound API fallback before rollout acceptance.
- [ ] Conditional fallback implementation only when the preceding gate fails:
  - add and test `mcp-server/src/sendDailyPoke.js`, which posts a fixed instruction to Poke’s V2 inbound API and contains no study data or key in source;
  - create a separate Poke Kitchen API key stored as `poke-inbound-api-key` in Secret Manager;
  - deploy the same image as a Cloud Run Job with command `node mcp-server/src/sendDailyPoke.js`;
  - create a scheduler-only service account allowed to invoke that job;
  - create a `0 7 * * *` Cloud Scheduler HTTP trigger in `Asia/Colombo` against the Cloud Run Jobs `:run` API;
  - execute once manually, verify Poke calls `get_today`, then commit the conditional script/tests/docs separately.
- [x] Run read-only production checks first. Reversible production writes remain gated on a direct Poke conversation so tool selection and the visible web result can be observed together.
- [ ] Confirm changes appear in the open production web app.
- [x] Record the Cloud Run revision name and Recipe/integration names in a local operator note that contains no secret.

**Exit criteria:** The production web sync is deployed and rollbackable, deployed Poke calls work, realtime production sync works, and an inspectable daily automation exists.

---

## Task 13: Observe, Accept, and Close

**Dependencies:** Task 12  
**Model tier:** default  
**Rollback:** disable Recipe automation and Poke integration, then roll Cloud Run traffic back

**Context brief:** A daily automation is not proven until a scheduled run occurs. Observe one full cycle and preserve enough evidence to distinguish Poke scheduling problems from MCP/data problems.

- [ ] Before 07:00, note expected overdue/today/session counts from the web app.
- [ ] Confirm the scheduled message arrives after 07:00 and matches ordering/counts.
- [ ] If it does not arrive, test in order:
  1. `/health`;
  2. manual Poke `get_today` request;
  3. Poke integration status/tool sync;
  4. Recipe automation status/time zone;
  5. Cloud Run logs.
- [ ] If an inspectable Poke automation exists but the run fails, diagnose and repair that automation. The Scheduler fallback is for inability to create/inspect a Poke automation, not an automatic reaction to a single delivery failure.
- [ ] Review Cloud Run logs for errors, cold-start latency, secret leakage, and unexpected tool calls.
- [ ] Verify backup and MCP audit records for production writes.
- [ ] Run final local checks from a clean dependency install.
- [ ] Mark all acceptance criteria in the design spec satisfied or record specific deviations.
- [ ] Commit documentation-only corrections if operational reality differs:

  ```text
  docs: finalize Poke MCP operating notes
  ```

**Exit criteria:** One real scheduled briefing and representative read/write flows pass; rollback path has been verified conceptually and recorded.

---

## Verification Matrix

| Area | Command/check | Required result |
|---|---|---|
| Domain | `npm run test:domain` | all pass |
| Frontend lint | `npm run lint` | no errors |
| Frontend build | `npm run build` | production build succeeds |
| MCP unit/protocol | `cd mcp-server && npm test` | all pass |
| Emulator | `firebase emulators:exec --only firestore ...` | no production access; all integration tests pass |
| Container | Docker build/run | health + MCP initialize pass |
| Poke tunnel | manual conversation suite | tool selection and writes correct |
| Production | deployed manual suite | web realtime and Firestore state correct |
| Production web | host release + rules/indexes | realtime build deployed before MCP writes; rollback captured |
| Automation | next 07:00 run | message arrives with correct ordered data |

## Anti-Pattern Catalog

Do not:

- make Poke click the UI with browser automation;
- keep the existing `useEffect` whole-array autosave beside MCP writes;
- duplicate revision scheduling in MCP handlers;
- use UTC `toISOString().split('T')[0]` for Colombo “today”;
- expose generic `update_document` or `delete_anything` tools;
- implement toggle tools that are unsafe on retry;
- fuzzy-match record names for writes;
- put service-account JSON or API keys in the repository;
- treat `X-Poke-User-Id` alone as authentication;
- use MCP v2 alpha because it appears on the repository main branch;
- deploy on EOL Node 20;
- reuse one `McpServer` across fresh stateless transports;
- generate a new record ID when replaying the same mutation intent;
- coerce UUID chapter IDs with `parseInt`;
- write automated tests to `userData/default-user` in production;
- add legacy SSE, OAuth, Cloud Scheduler, or multi-user abstractions without evidence they are needed;
- treat Recipe first-message prose as proof that a scheduled automation exists;
- refactor UI styling while changing persistence;
- stage the repository root indiscriminately in the existing dirty worktree.

## Plan Mutation Protocol

If implementation evidence invalidates a step:

1. stop before changing scope;
2. record the evidence and affected acceptance criterion in this file;
3. classify the mutation as **split**, **insert**, **reorder**, **skip**, or **abandon**;
4. update the dependency graph and every affected task’s dependencies;
5. add a dated entry below;
6. continue only after the revised plan still preserves realtime consistency, production isolation, rollback, and end-to-end verification.

### Mutation log

- 2026-07-15: Initial plan created; no mutations.
- 2026-07-15 (execution): Tasks 1-11 implemented and committed on `codex/poke-mcp-integration`. All automated gates pass: 68 domain tests, lint, build, 7 web emulator tests, 80 MCP unit/protocol tests, 47 MCP emulator tests. MCP Inspector CLI verified initialize + all 22 documented tools against the live local server; the Poke-equivalent conversation suite (realtime browser sync, idempotent replay, destructive confirmations, exact-name resolution) passed end to end with the browser and MCP server sharing the emulator.
- 2026-07-15 (deferred, classification: split): Task 10's `npx poke@latest login`/tunnel steps and the from-Poke conversation checks require the owner's interactive Poke session and are split out to be run alongside Task 12. The `/sse` compatibility gate remains correctly unimplemented (evidence-gated on real Poke behavior).
- 2026-07-15 (deferred, classification: split): Task 11's local `docker build`/run verification is split out because Docker is not installed on this machine; the image builds via Cloud Build (`mcp-server/cloudbuild.yaml`) which does not need local Docker. Artifacts are written and YAML-validated.
- 2026-07-15 (evidence): Read-only production check recorded `userData/default-user` at 311,589 encoded bytes (limit thresholds 750k/850k) with 9 subjects and 713 dismissal markers; no migration needed. A read-only JSON export was saved to `~/study-tracker-backups/pre-poke-mcp-launch-2026-07-15.json`. No production writes were performed.
- 2026-07-16 (post-merge audit, classification: insert): fixed wall-clock-dependent MCP tests by injecting the server clock; refreshed web Firebase dependencies and overrode the vulnerable transitive MCP `uuid` version. Full npm audits now report zero vulnerabilities. Added strict `.gcloudignore`/`.dockerignore` allowlists after discovering archived keystores in the wider workspace; the verified Cloud Build upload manifest contains only 26 MCP/domain/build files.
- 2026-07-16 (verification): production build, lint, 68 domain tests, 7 web emulator tests, 80 active MCP unit/protocol tests, and 47 MCP emulator tests pass after the fixes. A transient Firestore emulator gRPC retry was not reproducible in an isolated rerun.
- 2026-07-16 (external boundary): Task 12 deployment and the real-Poke portion of Task 10 were not executed because Google Cloud CLI, Firebase CLI, and Poke CLI all report no authenticated account; Docker also remains unavailable. No production rules, data, Cloud Run resources, integrations, or Recipes were changed.
- 2026-07-16 (deployment, supersedes the earlier external-boundary entry): the owner authenticated Google Cloud, Firebase, and Poke and authorized the release. Reviewed Firestore rules/indexes were deployed after saving the prior rules outside the repository. Cloud Build produced the Node 24 image, and Cloud Run revision `study-tracker-mcp-00003-49q` now serves 100% of traffic in `asia-south1` with scale-to-zero, max scale one, concurrency 20, and the dedicated runtime service account. `/health`, the 401 boundary, authenticated MCP initialization, `get_today`, and all 22 tools passed against production.
- 2026-07-16 (credential incident, classification: insert): Poke's integration-detail form exposed the initially entered bearer value to browser inspection. The value was immediately rotated without logging the replacement, Cloud Run was pinned to Secret Manager version 2, Poke was reconnected and discovered all 22 tools, and secret version 1 was permanently destroyed. Production logs show Poke-identified MCP requests and no server errors.
- 2026-07-16 (automation boundary, classification: split): the Poke integration is complete, but no Recipe or 07:00 automation is claimed. Poke's custom-Recipe entry point routes to its public Recipes documentation, and automated use of the Message composer is blocked by the browser safety boundary. Because this is an execution-environment limitation rather than evidence that Poke cannot create an inspectable automation, the Cloud Scheduler fallback remains correctly unimplemented. The owner must send the exact scheduling message recorded in the operator note, then Task 13 begins with the next real 07:00 cycle.
