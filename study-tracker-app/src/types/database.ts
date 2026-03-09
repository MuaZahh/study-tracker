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
  session: 'MJ' | 'ON' | 'JN';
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
  onboarded: boolean;
  is_ad_free: boolean;
  timezone_offset: string | null;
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
  last_studied_at: string | null;
  created_at: string;
}

export const SESSION_LABELS: Record<PastPaper['session'], string> = {
  MJ: 'May/June',
  ON: 'Oct/Nov',
  JN: 'January',
};
