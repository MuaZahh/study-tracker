-- Add source column to flashcards (tracks origin: manual, ai, import)
ALTER TABLE public.flashcards
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';

-- Rate limiting table for AI generations
CREATE TABLE IF NOT EXISTS public.ai_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_count integer NOT NULL,
  input_type text NOT NULL CHECK (input_type IN ('text', 'pdf')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.ai_generations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own generations" ON public.ai_generations
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own generations" ON public.ai_generations
  FOR INSERT WITH CHECK (auth.uid() = user_id);
