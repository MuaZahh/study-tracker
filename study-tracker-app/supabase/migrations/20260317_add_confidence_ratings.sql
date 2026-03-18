CREATE TABLE IF NOT EXISTS public.chapter_confidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  confidence integer NOT NULL CHECK (confidence >= 1 AND confidence <= 5),
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, chapter_id)
);

ALTER TABLE public.chapter_confidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own confidence" ON public.chapter_confidence
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
