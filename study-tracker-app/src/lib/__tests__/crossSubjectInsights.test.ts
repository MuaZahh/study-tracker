/**
 * Cross-subject insights engine tests
 *
 * Tests every insight generator in isolation and the main computeInsights().
 */
import {
  computeInsights,
  selectTopInsight,
} from '../crossSubjectInsights';
import type {
  Subject,
  StudySession,
  Chapter,
  PastPaper,
  TimerSession,
} from '@/src/types/database';

// ── Fixtures ─────────────────────────────────────────────────────────────────

function makeSubject(id: string, name: string): Subject {
  return {
    id,
    user_id: 'user1',
    name,
    exam_board: 'AQA',
    level: 'GCSE',
    color: '#fff',
    icon: 'book',
    sort_order: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

function makeSession(
  subjectId: string,
  chapterId: string,
  revisions: { date: string; completed: boolean }[],
  studyDate?: string,
): StudySession {
  return {
    id: `session_${subjectId}_${chapterId}`,
    user_id: 'user1',
    subject_id: subjectId,
    chapter_id: chapterId,
    study_date: studyDate ?? '2026-05-01',
    revisions: revisions.map((r) => ({
      date: r.date,
      completed: r.completed,
      options: {},
    })),
    notes: null,
    created_at: '2026-01-01T00:00:00.000Z',
  } as StudySession;
}

function makePaper(
  subjectId: string,
  year: number,
  session: 'MJ' | 'ON' | 'JN' | 'FM',
  score: number,
  difficultChapters?: Chapter[],
): PastPaper {
  return {
    id: `paper_${subjectId}_${year}_${session}`,
    subject_id: subjectId,
    year,
    session: session as 'MJ' | 'ON' | 'JN' | 'FM',
    paperNumber: '1',
    score,
    difficultChapters: difficultChapters ?? [],
    notes: [],
    created_at: '2026-01-01T00:00:00.000Z',
  };
}

function makeChapter(
  subjectId: string,
  id: string,
  name: string,
  topicalsCompleted = false,
): Chapter {
  return {
    id,
    user_id: 'user1',
    subject_id: subjectId,
    name,
    topicals_completed: topicalsCompleted,
    sort_order: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

function makeTimerSession(
  subjectId: string,
  durationSeconds: number,
  created_at: string,
): TimerSession {
  return {
    id: `timer_${subjectId}_${created_at}`,
    user_id: 'user1',
    subject_id: subjectId,
    duration_seconds: durationSeconds,
    created_at,
    updated_at: created_at,
  } as any;
}

describe('crossSubjectInsights', () => {
  const today = '2026-05-15';

  describe('computeInsights', () => {
    it('returns empty array when no subjects', () => {
      const result = computeInsights({
        subjects: [],
        allSessions: [],
        allChapters: [],
        allPastPapers: [],
        allTimerSessions: [],
        today,
      });
      expect(result).toEqual([]);
    });

    it('returns empty insights for healthy student with all green', () => {
      const biology = makeSubject('bio', 'Biology');
      const ch1 = makeChapter('bio', 'ch1', 'Cell Biology', true);
      // Healthy: 100% revision rate, 90% avg score, recent papers good
      const sessions = [
        makeSession(
          'bio',
          'ch1',
          [
            { date: '2026-05-14', completed: true },
            { date: '2026-05-13', completed: true },
            { date: '2026-05-12', completed: true },
          ],
          '2026-05-14',
        ),
      ];
      const papers = [
        makePaper('bio', 2026, 'MJ', 90, []),
        makePaper('bio', 2026, 'FM', 88, []),
        makePaper('bio', 2025, 'ON', 85, []),
      ];

      const result = computeInsights({
        subjects: [biology],
        allSessions: sessions,
        allChapters: [ch1],
        allPastPapers: papers,
        allTimerSessions: [],
        today,
      });

      // No critical or warning insights expected for healthy student
      const criticalOrWarning = result.filter(
        (i) => i.priority === 'critical' || i.priority === 'warning',
      );
      expect(criticalOrWarning).toHaveLength(0);
      // May have positive (exam_ready) since avg >= 80 and revision >= 75
      const positives = result.filter((i) => i.priority === 'positive');
      expect(positives.length).toBeGreaterThanOrEqual(1);
    });

    it('produces SUBJECT_AT_RISK for low recent scores', () => {
      const biology = makeSubject('bio', 'Biology');
      const ch1 = makeChapter('bio', 'ch1', 'Cell Biology');
      const sessions = [
        makeSession(
          'bio',
          'ch1',
          [
            { date: '2026-05-14', completed: true },
            { date: '2026-05-13', completed: true },
          ],
          '2026-05-14',
        ),
      ];
      const papers = [
        makePaper('bio', 2026, 'MJ', 40, []),
        makePaper('bio', 2026, 'FM', 35, []),
        makePaper('bio', 2025, 'ON', 42, []),
      ];

      const result = computeInsights({
        subjects: [biology],
        allSessions: sessions,
        allChapters: [ch1],
        allPastPapers: papers,
        allTimerSessions: [],
        today,
      });

      const risk = result.filter((i) => i.type === 'SUBJECT_AT_RISK');
      expect(risk.length).toBeGreaterThanOrEqual(1);
      expect(risk[0].title).toContain('needs urgent attention');
      expect(risk[0].priority).toBe('critical');
    });

    it('produces SUBJECT_AT_RISK for low revision rate', () => {
      const biology = makeSubject('bio', 'Biology');
      const ch1 = makeChapter('bio', 'ch1', 'Cell Biology');

      // Many revisions due, few completed
      const revisions = Array.from({ length: 15 }, (_, i) => ({
        date: `2026-05-${String(i + 1).padStart(2, '0')}`,
        completed: i < 3, // Only 3 completed out of 15
      }));

      const sessions = [
        makeSession('bio', 'ch1', revisions, '2026-05-14'),
      ];

      const result = computeInsights({
        subjects: [biology],
        allSessions: sessions,
        allChapters: [ch1],
        allPastPapers: [],
        allTimerSessions: [],
        today,
      });

      const risk = result.filter((i) => i.type === 'SUBJECT_AT_RISK');
      expect(risk.length).toBeGreaterThanOrEqual(1);
      expect(risk[0].title).toContain('needs urgent attention');
    });

    it('produces REVISION_CRISIS when global completion < 40%', () => {
      const bio = makeSubject('bio', 'Biology');
      const chem = makeSubject('chem', 'Chemistry');
      const chB = makeChapter('bio', 'chB', 'Cell Bio');

      const revisions = Array.from({ length: 10 }, (_, i) => ({
        date: `2026-05-${String(i + 1).padStart(2, '0')}`,
        completed: i < 2, // 2/10 completed
      }));

      const sessions = [makeSession('bio', 'chB', revisions, '2026-05-14')];

      const result = computeInsights({
        subjects: [bio, chem],
        allSessions: sessions,
        allChapters: [chB],
        allPastPapers: [],
        allTimerSessions: [],
        today,
      });

      const crisis = result.filter((i) => i.type === 'REVISION_CRISIS');
      expect(crisis.length).toBeGreaterThanOrEqual(1);
      expect(crisis[0].title).toContain('20%');
    });

    it('produces NEGLECTED_SUBJECT when not studied for 14+ days', () => {
      const bio = makeSubject('bio', 'Biology');
      const ch1 = makeChapter('bio', 'ch1', 'Cell Bio');

      // Old study session (20 days ago)
      const oldSession = makeSession(
        'bio',
        'ch1',
        [
          { date: '2026-04-25', completed: false },
          { date: '2026-04-24', completed: true },
        ],
        '2026-04-25',
      );

      const result = computeInsights({
        subjects: [bio],
        allSessions: [oldSession],
        allChapters: [ch1],
        allPastPapers: [],
        allTimerSessions: [],
        today,
      });

      const neglected = result.filter((i) => i.type === 'NEGLECTED_SUBJECT');
      expect(neglected.length).toBeGreaterThanOrEqual(1);
      expect(neglected[0].title).toContain("hasn't been touched");
    });

    it('produces DIFFICULT_CHAPTER_UNREVISED', () => {
      const bio = makeSubject('bio', 'Biology');
      const ch1 = makeChapter('bio', 'ch1', 'Photosynthesis');
      const papers = [
        makePaper('bio', 2026, 'MJ', 55, [
          { id: 'ch1', name: 'Photosynthesis' },
          { id: 'ch2', name: 'Respiration' },
        ]),
        makePaper('bio', 2026, 'FM', 60, [
          { id: 'ch1', name: 'Photosynthesis' },
        ]),
      ];

      const result = computeInsights({
        subjects: [bio],
        allSessions: [],
        allChapters: [ch1],
        allPastPapers: papers,
        allTimerSessions: [],
        today,
      });

      const diff = result.filter((i) => i.type === 'DIFFICULT_CHAPTER_UNREVISED');
      expect(diff.length).toBeGreaterThanOrEqual(1);
      expect(diff[0].title).toContain('keeps coming up');
    });

    it('produces STUDY_IMBALANCE with 3+ subjects and 60%+ focus', () => {
      const subA = makeSubject('a', 'Subject A');
      const subB = makeSubject('b', 'Subject B');
      const subC = makeSubject('c', 'Subject C');
      const chA = makeChapter('a', 'chA', 'A Content');

      const timer = makeTimerSession('a', 7200, '2026-05-14T10:00:00.000Z');
      const timerB = makeTimerSession('b', 300, '2026-05-14T10:00:00.000Z');
      const timerC = makeTimerSession('c', 300, '2026-05-13T10:00:00.000Z');

      const result = computeInsights({
        subjects: [subA, subB, subC],
        allSessions: [],
        allChapters: [chA],
        allPastPapers: [],
        allTimerSessions: [timer, timerB, timerC],
        today,
      });

      const imbalance = result.filter((i) => i.type === 'STUDY_IMBALANCE');
      expect(imbalance.length).toBeGreaterThanOrEqual(1);
      expect(imbalance[0].title).toContain('Most study time');
    });

    it('produces MOMENTUM_BUILDING when activity increases', () => {
      const bio = makeSubject('bio', 'Biology');
      const ch1 = makeChapter('bio', 'ch1', 'Cell Bio');

      const sessions = [
        makeSession(
          'bio',
          'ch1',
          [
            // This week: 2 days, 100% completion
            { date: '2026-05-14', completed: true },
            { date: '2026-05-14', completed: true },
            { date: '2026-05-13', completed: true },
            // Last week: 1 day
            { date: '2026-05-06', completed: false },
            { date: '2026-05-06', completed: false },
          ],
          '2026-05-14',
        ),
      ];

      const result = computeInsights({
        subjects: [bio],
        allSessions: sessions,
        allChapters: [ch1],
        allPastPapers: [],
        allTimerSessions: [],
        today,
      });

      const momentum = result.filter((i) => i.type === 'MOMENTUM_BUILDING');
      expect(momentum.length).toBeGreaterThanOrEqual(1);
      expect(momentum[0].title).toContain("building momentum");
    });

    it('produces EXAM_READY for high-performing subject', () => {
      const bio = makeSubject('bio', 'Biology');
      const ch1 = makeChapter('bio', 'ch1', 'Cell Bio', true); // topicals done
      const ch2 = makeChapter('bio', 'ch2', 'Genetics', true);

      // 100% revision rate, 100% avg score, all topicals done
      const sessions = [
        makeSession(
          'bio',
          'ch1',
          [
            { date: '2026-05-14', completed: true },
            { date: '2026-05-13', completed: true },
            { date: '2026-05-12', completed: true },
          ],
          '2026-05-14',
        ),
      ];
      const papers = [
        makePaper('bio', 2026, 'MJ', 92, []),
        makePaper('bio', 2026, 'FM', 90, []),
        makePaper('bio', 2025, 'ON', 88, []),
      ];

      const result = computeInsights({
        subjects: [bio],
        allSessions: sessions,
        allChapters: [ch1, ch2],
        allPastPapers: papers,
        allTimerSessions: [],
        today,
      });

      const ready = result.filter((i) => i.type === 'EXAM_READY_SUBJECT');
      expect(ready.length).toBeGreaterThanOrEqual(1);
      expect(ready[0].title).toContain('exam-ready');
    });

    it('produces NO_PAPERS_LOGGED when many sessions but no papers', () => {
      const bio = makeSubject('bio', 'Biology');
      const ch1 = makeChapter('bio', 'ch1', 'Cell Bio');

      const sessions = Array.from({ length: 6 }, (_, i) =>
        makeSession(
          'bio',
          `ch${i}`,
          [{ date: '2026-05-14', completed: true }],
          '2026-05-14',
        ),
      );

      const result = computeInsights({
        subjects: [bio],
        allSessions: sessions,
        allChapters: [ch1],
        allPastPapers: [],
        allTimerSessions: [],
        today,
      });

      const noPapers = result.filter((i) => i.type === 'NO_PAPERS_LOGGED');
      expect(noPapers.length).toBeGreaterThanOrEqual(1);
      expect(noPapers[0].title).toContain('Test yourself');
    });

    it('produces TOPICALS_OPPORTUNITY for subjects with many incomplete topicals', () => {
      const bio = makeSubject('bio', 'Biology');
      const chapters = Array.from({ length: 5 }, (_, i) =>
        makeChapter('bio', `ch${i}`, `Chapter ${i}`, false),
      );
      chapters[0] = makeChapter('bio', 'ch0', 'Chapter 0', true); // only 1/5 done

      const papers = [
        makePaper('bio', 2025, 'ON', 70, []),
        makePaper('bio', 2026, 'FM', 75, []),
      ];

      const result = computeInsights({
        subjects: [bio],
        allSessions: [],
        allChapters: chapters,
        allPastPapers: papers,
        allTimerSessions: [],
        today,
      });

      const topical = result.filter((i) => i.type === 'TOPICALS_OPPORTUNITY');
      expect(topical.length).toBeGreaterThanOrEqual(1);
      expect(topical[0].title).toContain('Complete topicals');
    });

    it('produces STREAK_MILESTONE at exactly 7 days', () => {
      const bio = makeSubject('bio', 'Biology');
      const ch1 = makeChapter('bio', 'ch1', 'Cell Bio');

      // Build 7 consecutive days of completed revisions prior to today
      const revisions = [];
      for (let i = 1; i <= 7; i++) {
        const date = new Date(`${today}T00:00:00`);
        date.setDate(date.getDate() - i);
        revisions.push({
          date: date.toISOString().slice(0, 10),
          completed: true,
        });
      }

      const sessions = [
        makeSession('bio', 'ch1', revisions, '2026-05-14'),
      ];

      const result = computeInsights({
        subjects: [bio],
        allSessions: sessions,
        allChapters: [ch1],
        allPastPapers: [],
        allTimerSessions: [],
        today,
      });

      const streak = result.filter((i) => i.type === 'STREAK_MILESTONE');
      expect(streak.length).toBeGreaterThanOrEqual(1);
      expect(streak[0].title).toContain('7-day');
    });
  });

  describe('selectTopInsight', () => {
    const mockInsights = [
      { id: 'a', type: 'A', priority: 'info' as const, title: 'A', subtitle: '', actionType: 'none' as const, score: 100 },
      { id: 'b', type: 'B', priority: 'info' as const, title: 'B', subtitle: '', actionType: 'none' as const, score: 50 },
      { id: 'c', type: 'C', priority: 'info' as const, title: 'C', subtitle: '', actionType: 'none' as const, score: 10 },
    ];

    it('returns null for empty insights', () => {
      expect(selectTopInsight([], null)).toBeNull();
    });

    it('returns first insight when no rotation state', () => {
      expect(selectTopInsight(mockInsights, null)?.id).toBe('a');
    });

    it('returns first insight when nothing shown recently', () => {
      const state = { lastShownId: 'b', lastShownAt: new Date(Date.now() - 24 * 3_600_000).toISOString() };
      expect(selectTopInsight(mockInsights, state)?.id).toBe('a');
    });

    it('penalizes same insight shown within 6 hours', () => {
      const state = { lastShownId: 'a', lastShownAt: new Date(Date.now() - 2 * 3_600_000).toISOString() };
      const result = selectTopInsight(mockInsights, state);
      // 'a' should be penalized heavily, so 'b' wins
      expect(result?.id).toBe('b');
    });
  });
});
