CREATE TABLE public.flashcards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  front text NOT NULL,
  back text NOT NULL,
  confidence smallint NOT NULL DEFAULT 0,
  times_studied int NOT NULL DEFAULT 0,
  last_studied_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own flashcards"
  ON public.flashcards FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can insert own flashcards"
  ON public.flashcards FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own flashcards"
  ON public.flashcards FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "Users can delete own flashcards"
  ON public.flashcards FOR DELETE
  USING (user_id = auth.uid());

CREATE INDEX idx_flashcards_chapter ON public.flashcards(chapter_id);
CREATE INDEX idx_flashcards_subject ON public.flashcards(subject_id);
