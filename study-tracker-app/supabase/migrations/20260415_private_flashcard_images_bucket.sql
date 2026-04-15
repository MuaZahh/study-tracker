-- Make the flashcard-images bucket private (requires service_role to change)
-- After applying: existing public URLs will stop working.
-- The app will use signed URLs instead.
UPDATE storage.buckets
SET public = false
WHERE id = 'flashcard-images';

-- RLS policy: users can only access their own images
-- The path structure is: {userId}/{flashcardId}/{side}.jpg
CREATE POLICY "Users can upload own images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'flashcard-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Users can read own images"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'flashcard-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Users can delete own images"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'flashcard-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);
