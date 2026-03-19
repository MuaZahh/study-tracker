<!-- Updated: 2026-03-18 | Files scanned: 15 | Token estimate: ~750 -->
# Data Model

## Entities (src/types/database.ts)

```
Profile { id, full_name, onboarded, is_ad_free, timezone_offset }
    │
    └──< Subject { id, user_id, name, icon_name, color_index, custom_color, sort_order, board_id, tier_id, curriculum_subject_id, syllabus_year }
            │
            ├──< Chapter { id, subject_id, name, topicals_completed, sort_order }
            │       │
            │       └──< Flashcard { id, chapter_id, subject_id, user_id, front, back, confidence(0|1|2), times_studied, correct_count, wrong_count, last_studied_at }
            │
            ├──< PastPaper { id, subject_id, session(MJ|ON|JN), year, paperNumber, score, difficultChapters[], notes[] }
            │       │
            │       └──< PastPaperNote { id, past_paper_id, title, body }
            │
            ├──< StudySession { id, subject_id, chapter_id, chapter_name, study_date, revisions[] }
            │       │
            │       └──< Revision { id, date, cycle("Day 3"|"Day 7"|"Day 14"|"Day 30"|"Maintenance"), completed }
            │
            └──< TimerSession { id, subject_id, name, duration_seconds, mode(stopwatch|countdown), started_at }
```

## Supabase Migrations (20 total)

```
20260224  create_study_timer_sessions
20260301  add_curriculum_metadata
20260302  add_ad_free_column
20260302  create_past_paper_notes
20260303  add_syllabus_year_column
20260303  allow_multiple_notes
20260303  delete_user_function
20260306  add_color_index_column
20260306  add_custom_color_column
20260309  add_flashcards_table
20260310  add_flashcard_study_counts
20260311  check_email_exists
20260312  fix_delete_user_search_path
20260312  revoke_anon_check_email
20260313  add_purged_revision_count
20260317  add_ai_generation_tables
20260317  add_confidence_ratings
20260317  add_credits_and_insights
20260317  add_exam_dates
20260317  add_study_plans
```

## Cache Keys (dataCache.ts)

```
"chapters:<subjectId>"       → Chapter[]
"sessions:<subjectId>"       → StudySession[]
"pastPapers:<subjectId>"     → PastPaper[]
"timerSessions:<subjectId>"  → TimerSession[]
"flashcardCount:<subjectId>" → number
"timerHours:<subjectId>"     → number
"homeData"                   → HomeData { todayRevisions, weeklyHours, insight, sessions }
"homeDirty"                  → boolean (set by subject detail mutations, consumed by home screen listener)
```

Pattern: stale-while-revalidate with event-based cross-screen sync via `onCacheUpdate()`.
Optimistic updates via `cacheUpdate(key, updaterFn)` → notifies all listeners.
**homeDirty pattern**: subject detail sets `cacheSet('homeDirty', true)` after chapter/session/revision mutations → home listens via `onCacheUpdate('homeDirty')` → rebuilds stats synchronously from cache → `cacheInvalidate('homeDirty')`.
**Flashcard cache invalidation**: `cacheInvalidate` runs for ALL studied chapter IDs after flashcard study save (not just one chapter).
**Confidence data flow**: loaded on subject mount → passed as prop from subject detail → ChapterList → ChapterItem.

## InsightsTab Data (src/components/subject/InsightsTab.tsx)

### Composite Chapter Risk Scoring
The InsightsTab computes a composite risk score for each chapter by cross-referencing:
- Past paper difficulty (how often a chapter appears in `difficultChapters[]`)
- Flashcard accuracy (`correct_count` vs `wrong_count`)
- Overdue revisions (incomplete revisions past their date)
- Revision adherence (completed/total ratio)
- Confidence ratings (1-5 scale)
- Topicals completion status

### Per-Chapter Mastery (`chapterMasteryDetails` useMemo)
Categorizes each chapter as mastered/confident/needs-review/not-started with reasoning, exposed via tappable Mastery stat → Chapter Mastery dialog.

## Service Layer (supabaseService.ts — 1058 LOC)

### Auth
signUp, signIn, signOut, getSession, signInWithGoogle, checkEmailExists (RPC)

### Profile
fetchProfile, updateProfile, updatePassword, deleteAccount, completeOnboarding

### Subject CRUD
fetchSubjects (sort_order + created_at), createSubject, updateSubject, deleteSubject, applySubjectChanges (batch), backfillCurriculumMetadata

### Chapter CRUD
fetchChapters, fetchAllChapters, createChapter, updateChapter, deleteChapter

### Flashcard CRUD
fetchFlashcards, fetchFlashcardsBySubject, fetchAllFlashcardCounts, createFlashcard, createFlashcardsBulk, updateFlashcard, updateFlashcardsBulk, deleteFlashcard

### Past Paper CRUD
fetchPastPapers, fetchAllPastPapers, createPastPaper, updatePastPaper, deletePastPaper

### Past Paper Notes
createPastPaperNote, updatePastPaperNote, deletePastPaperNote

### Study Sessions
fetchStudySessions, fetchAllStudySessions, createStudySession, toggleRevision, deleteStudySession

### Timer Sessions
fetchTimerSessions, fetchAllTimerSessions, createTimerSession, deleteTimerSession

### Theme
fetchUserTheme, updateUserTheme
