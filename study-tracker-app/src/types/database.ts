export interface Subject {
  id: string;
  user_id?: string;
  name: string;
  icon_name: string;
  color_index?: number | null;
  custom_color?: string | null;
  sort_order: number;
  board_id?: string | null;
  tier_id?: string | null;
  curriculum_subject_id?: string | null;
  syllabus_year?: string | null;
  exam_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface Chapter {
  id: string;
  subject_id: string;
  name: string;
  topicals_completed: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PastPaperNote {
  id: string;
  past_paper_id: string;
  title: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface PastPaper {
  id: string;
  subject_id: string;
  session: 'MJ' | 'ON' | 'JN' | 'FM';
  year: number;
  paperNumber: string;
  score: number;
  difficultChapters: Chapter[];
  notes: PastPaperNote[];
  created_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  first_name: string | null;
  onboarded: boolean;
  ai_credits: number;
  purchased_credits: number;
  has_insights: boolean;
  is_pro: boolean;
  pro_expires_at: string | null;
  credits_reset_at: string;
  timezone_offset: string | null;
  weekly_goal_hours: number;
  created_at: string;
  updated_at: string;
}

export interface Revision {
  id: string;
  date: string;          // YYYY-MM-DD
  cycle: string;         // "Day 3", "Day 7", "Day 14", "Day 30", "Maintenance"
  completed: boolean;
}

export interface StudySession {
  id: string;
  subject_id: string;
  chapter_id: string;
  chapter_name: string;
  study_date: string;    // YYYY-MM-DD
  revisions: Revision[];
  /** Running total of completed revisions purged from old weeks */
  purgedCompletedCount?: number;
  created_at: string;
}

export interface TimerSession {
  id: string;
  subject_id: string;
  name: string;
  duration_seconds: number;
  mode: 'stopwatch' | 'countdown';
  started_at: string;
  created_at: string;
}

export interface Flashcard {
  id: string;
  chapter_id: string;
  subject_id: string;
  user_id: string;
  front: string;
  back: string;
  confidence: 0 | 1 | 2;  // 0=unseen, 1=weak, 2=strong
  times_studied: number;
  correct_count: number;
  wrong_count: number;
  last_studied_at: string | null;
  source?: 'manual' | 'ai' | 'import';
  distractors?: string[] | null;
  front_image_url?: string | null;
  back_image_url?: string | null;
  created_at: string;
}

export interface PlanTask {
  id: string;
  type: 'study_chapter' | 'past_paper' | 'review_flashcards';
  subjectId: string;
  subjectName: string;
  chapterId?: string;
  chapterName?: string;
  title: string;
  reason: string;
  estimatedMinutes: number;
  priority: 'urgent' | 'important' | 'maintenance';
  completed: boolean;
  coachingNote?: string;
  studyTechnique?: string;
}

export interface StudyPlan {
  id: string;
  user_id: string;
  plan_date: string;
  tasks: PlanTask[];
  ai_enhanced: boolean;
  daily_message: string | null;
  created_at: string;
}

export const SESSION_LABELS: Record<PastPaper['session'], string> = {
  JN: 'January',
  FM: 'Feb/March',
  MJ: 'May/June',
  ON: 'Oct/Nov',
};
