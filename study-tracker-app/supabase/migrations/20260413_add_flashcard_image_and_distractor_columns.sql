-- Add distractors column for Learn mode MCQ generation (AI-generated cards store 3 wrong answers)
ALTER TABLE public.flashcards
  ADD COLUMN IF NOT EXISTS distractors jsonb;

-- Add image URL columns for flashcard image attachments
ALTER TABLE public.flashcards
  ADD COLUMN IF NOT EXISTS front_image_url text,
  ADD COLUMN IF NOT EXISTS back_image_url text;
