<!-- Updated: 2026-03-22 | Files scanned: 18 | Token estimate: ~850 -->
# Data Model

## Entities (src/types/database.ts)

```
Profile { id, full_name, onboarded, ai_credits, has_insights, timezone_offset, weekly_goal_hours }
    |
    +--< Subject { id, user_id, name, icon_name, color_index, custom_color, sort_order, board_id, tier_id, curriculum_subject_id, syllabus_year, exam_date }
            |
            |--< Chapter { id, subject_id, name, topicals_completed, sort_order }
            |       |
            |       +--< Flashcard { id, chapter_id, subject_id, user_id, front, back, confidence(0|1|2), times_studied, correct_count, wrong_count, last_studied_at, source('manual'|'ai'|'import'), distractors[] }
            |
            |--< PastPaper { id, subject_id, session(MJ|ON|JN), year, paperNumber, score, difficultChapters[], notes[] }
            |       |
            |       +--< PastPaperNote { id, past_paper_id, title, body }
            |
            |--< StudySession { id, subject_id, chapter_id, chapter_name, study_date, revisions[], purgedCompletedCount }
            |       |
            |       +--< Revision { id, date, cycle("Day 3"|"Day 7"|"Day 14"|"Day 30"|"Maintenance"), completed }
            |
            +--< TimerSession { id, subject_id, name, duration_seconds, mode(stopwatch|countdown), started_at }

StudyPlan { id, user_id, plan_date, tasks: PlanTask[], ai_enhanced, daily_message }
    +--< PlanTask { id, type, subjectId, subjectName, chapterId, chapterName, title, reason, estimatedMinutes, priority(urgent|important|maintenance), completed, coachingNote, studyTechnique }

user_ai_insights { id, user_id, generated_at, expires_at, insights(jsonb), data_hash, credits_spent, created_at }
    +-- insights: AIInsight[] { id, category, title, description, priority, action, subject_ids, highlight, visual }

ai_generations { id, user_id, card_count, input_type, created_at }
```

## AI Insight Types (src/types/aiInsights.ts)

```
AIInsight { id, category(exam_readiness|study_pattern|priority|strategy|motivation), title, description, priority(1-5), action(AIInsightAction|null), subject_ids[], highlight(InsightHighlight|null), visual(InsightVisual|null) }
AIInsightAction { action_key(string -- one of 17 keys in ACTION_KEY_MAP), subject_id(optional), label(optional) } -- backward compat: old target/params/label format also supported
InsightHighlight { value, label }
InsightVisual { type('progress_bar'|'bar_chart'|'stat_row'|'none'), data(ProgressBarData|BarChartData|StatRowData|null) }
```

## Aggregated Study Data (src/lib/insightDataAggregator.ts)

```
AggregatedStudyData { generated_for, subjects: SubjectStats[], global: GlobalStats }
SubjectStats { subject_id, subject_name, total_chapters, completed_chapters, chapters: ChapterStats[], flashcard_summary, past_papers, timer_hours_total, timer_hours_last_7d, last_studied_date }
GlobalStats { total_subjects, total_study_hours_7d, total_study_hours_30d, active_revision_streak, days_since_first_session }
```

## Study Types (src/types/study.ts)

```
Grade { id, confidence(0|1|2), times_studied, correct_count, wrong_count, last_studied_at }
LearnQuestion { card: Flashcard, prompt, correctAnswer, options[] }
```

## Match Engine Types (src/lib/matchEngine.ts)

```
MatchTile { id, cardId, text, type('front'|'back') }
TileState = 'default' | 'selected' | 'correct' | 'wrong' | 'matched'
-- max 4 pairs, always 2 columns
```

## Supabase Tables

| Table | Key Columns | Purpose |
|-------|-------------|---------|
| `profiles` | id, full_name, onboarded, ai_credits, has_insights, timezone_offset, weekly_goal_hours | User profile + monetization |
| `subjects` | id, user_id, name, icon_name, color_index, exam_date | User subjects |
| `chapters` | id, subject_id, name, topicals_completed, sort_order | Subject chapters |
| `flashcards` | id, chapter_id, subject_id, confidence, distractors | Study flashcards |
| `study_sessions` | id, subject_id, chapter_id, revisions[] | Spaced repetition |
| `timer_sessions` | id, subject_id, name, duration_seconds, mode | Timer + auto-tracked study time |
| `past_papers` | id, subject_id, session, year, score | Past paper records |
| `past_paper_notes` | id, past_paper_id, title, body | Notes on papers |
| `ai_generations` | id, user_id, card_count, input_type | Flashcard generation log (free tier tracking) |
| `user_ai_insights` | id, user_id, insights(jsonb), data_hash, credits_spent, expires_at | Cached AI insights (7-day TTL) |
| `study_plans` | id, user_id, plan_date, tasks[], ai_enhanced | Daily study plans |
| `confidence_ratings` | id, chapter_id, user_id, rating | Chapter confidence (1-5) |

## Supabase RPC Functions

| Function | Purpose |
|----------|---------|
| `get_boot_data(user_id)` | Single RPC replacing 4-5 parallel queries at boot; returns chapters, study sessions, timer sessions, flashcard counts, and profile data for all subjects in one round-trip |
| `check_email_exists(email)` | Returns boolean; anon access revoked (auth only) |
| `delete_user()` | Deletes calling user's account + all data |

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
"chapters:<subjectId>"       -> Chapter[]
"sessions:<subjectId>"       -> StudySession[]
"pastPapers:<subjectId>"     -> PastPaper[]
"timerSessions:<subjectId>"  -> TimerSession[]
"flashcardCount:<subjectId>" -> number
"flashcards:<subjectId>"     -> Flashcard[]
"timerHours:<subjectId>"     -> number
"homeData"                   -> HomeData { todayRevisions, weeklyHours, insight, sessions }
"homeDirty"                  -> boolean (set by subject detail mutations, consumed by home screen listener)
"recentTimerSessions"        -> TimerSession[]
```

Pattern: stale-while-revalidate with event-based cross-screen sync via `onCacheUpdate()`.
Optimistic updates via `cacheUpdate(key, updaterFn)` -> notifies all listeners.
**homeDirty pattern**: subject detail sets `cacheSet('homeDirty', true)` after chapter/session/revision mutations -> home listens via `onCacheUpdate('homeDirty')` -> rebuilds stats synchronously from cache -> `cacheInvalidate('homeDirty')`.
**Flashcard cache invalidation**: `cacheInvalidate` runs for ALL studied chapter IDs after flashcard study save (not just one chapter).
**Confidence data flow**: loaded on subject mount -> passed as prop from subject detail -> ChapterList -> ChapterItem.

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
Categorizes each chapter as mastered/confident/needs-review/not-started with reasoning, exposed via tappable Mastery stat -> Chapter Mastery dialog.

## Boot Query Strategy

- **Total queries on boot**: 2 (down from 4-5 parallel)
  1. `fetchSubjects` -- loads all subjects for the user
  2. `get_boot_data()` RPC -- single call returns chapters, sessions, timer sessions, flashcard counts, profile (weekly goal, timezone, etc.) for all subjects
- **Past papers**: deferred -- loaded on subject detail mount via `loadAllData()` (`Promise.all` of papers + flashcards + flashcard count)
- **AsyncStorage subject cache**: removed -- subjects always fetched fresh from Supabase
- **Confidence ratings**: loaded separately on subject detail mount (depends on chapters)

## Service Layer (supabaseService.ts -- 1110 LOC)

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

### Flashcards (bulk)
fetchAllFlashcards (used by AI insights aggregator)

## Data Transfer (v2 format)

Export/import includes: subjects, chapters, study sessions, timer sessions, past papers, past paper notes, flashcards, confidence ratings.

## Auto Timer Sessions

All three study modes (Flashcards, Learn, Match) automatically create a `TimerSession` on session complete, tracking actual study duration per subject.
