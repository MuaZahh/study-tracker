ALTER TABLE public.flashcards
  ADD COLUMN correct_count int NOT NULL DEFAULT 0,
  ADD COLUMN wrong_count int NOT NULL DEFAULT 0;
