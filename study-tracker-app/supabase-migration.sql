-- ============================================================
-- Study Tracker — Full Supabase Migration
-- Paste this entire script into Supabase SQL Editor and run it.
-- ============================================================

-- 1. PROFILES (extends auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (id = auth.uid());

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid());

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (new.id, new.raw_user_meta_data->>'full_name');
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. SUBJECTS
CREATE TABLE public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  icon_name text NOT NULL,
  color_index smallint,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own subjects"
  ON public.subjects FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can insert own subjects"
  ON public.subjects FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own subjects"
  ON public.subjects FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "Users can delete own subjects"
  ON public.subjects FOR DELETE
  USING (user_id = auth.uid());

-- 3. CHAPTERS
CREATE TABLE public.chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  name text NOT NULL,
  topicals_completed boolean DEFAULT false,
  sort_order int DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own chapters"
  ON public.chapters FOR SELECT
  USING (subject_id IN (SELECT id FROM public.subjects WHERE user_id = auth.uid()));

CREATE POLICY "Users can insert own chapters"
  ON public.chapters FOR INSERT
  WITH CHECK (subject_id IN (SELECT id FROM public.subjects WHERE user_id = auth.uid()));

CREATE POLICY "Users can update own chapters"
  ON public.chapters FOR UPDATE
  USING (subject_id IN (SELECT id FROM public.subjects WHERE user_id = auth.uid()));

CREATE POLICY "Users can delete own chapters"
  ON public.chapters FOR DELETE
  USING (subject_id IN (SELECT id FROM public.subjects WHERE user_id = auth.uid()));

-- 4. PAST PAPERS
CREATE TABLE public.past_papers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  session text NOT NULL CHECK (session IN ('MJ', 'ON', 'JN')),
  year int NOT NULL,
  paper_number text NOT NULL,
  score int NOT NULL CHECK (score >= 0 AND score <= 100),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.past_papers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own past_papers"
  ON public.past_papers FOR SELECT
  USING (subject_id IN (SELECT id FROM public.subjects WHERE user_id = auth.uid()));

CREATE POLICY "Users can insert own past_papers"
  ON public.past_papers FOR INSERT
  WITH CHECK (subject_id IN (SELECT id FROM public.subjects WHERE user_id = auth.uid()));

CREATE POLICY "Users can update own past_papers"
  ON public.past_papers FOR UPDATE
  USING (subject_id IN (SELECT id FROM public.subjects WHERE user_id = auth.uid()));

CREATE POLICY "Users can delete own past_papers"
  ON public.past_papers FOR DELETE
  USING (subject_id IN (SELECT id FROM public.subjects WHERE user_id = auth.uid()));

-- 5. PAST PAPER ↔ CHAPTERS JUNCTION TABLE
CREATE TABLE public.past_paper_chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  past_paper_id uuid NOT NULL REFERENCES public.past_papers(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  UNIQUE (past_paper_id, chapter_id)
);

ALTER TABLE public.past_paper_chapters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own past_paper_chapters"
  ON public.past_paper_chapters FOR SELECT
  USING (past_paper_id IN (
    SELECT id FROM public.past_papers WHERE subject_id IN (
      SELECT id FROM public.subjects WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY "Users can insert own past_paper_chapters"
  ON public.past_paper_chapters FOR INSERT
  WITH CHECK (past_paper_id IN (
    SELECT id FROM public.past_papers WHERE subject_id IN (
      SELECT id FROM public.subjects WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY "Users can delete own past_paper_chapters"
  ON public.past_paper_chapters FOR DELETE
  USING (past_paper_id IN (
    SELECT id FROM public.past_papers WHERE subject_id IN (
      SELECT id FROM public.subjects WHERE user_id = auth.uid()
    )
  ));
