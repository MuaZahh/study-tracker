# Image Flashcards Design Spec

## Overview
Add image support to flashcards — students can attach images to front and/or back of any flashcard. Critical for Biology diagrams, Chemistry structures, Physics circuits, Math graphs.

## Data Model

### Flashcard type changes
Add to `src/types/database.ts`:
- `front_image_url: string | null`
- `back_image_url: string | null`

### Supabase migration
```sql
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS front_image_url text DEFAULT NULL;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS back_image_url text DEFAULT NULL;
```

### Storage bucket
- Bucket name: `flashcard-images`
- Public read, authenticated write
- Path convention: `{user_id}/{flashcard_id}/{front|back}.jpg`
- RLS: users can only write to their own `{user_id}/` prefix

## Image Upload

### Dependencies
- `expo-image-picker` (already in project)
- `expo-file-system` (already in project)

### Upload service (`src/services/imageUploadService.ts`)
- `pickImage(source: 'camera' | 'library')` — returns local URI
- `compressImage(uri: string)` — resize to max 800px width, compress to <1MB JPEG
- `uploadFlashcardImage(userId: string, flashcardId: string, side: 'front' | 'back', uri: string)` — uploads to Supabase Storage, returns public URL
- `deleteFlashcardImage(userId: string, flashcardId: string, side: 'front' | 'back')` — removes from storage

## UI Changes

### AddFlashcardModal
- Below each text input (front/back), add "Add Image" button (camera icon + text)
- Tap opens action sheet: "Take Photo" / "Choose from Library" / "Cancel"
- When image selected: show 120px thumbnail preview with X button to remove
- Upload happens on save (not during picking)
- If editing existing card with image: show current image as thumbnail

### FlashcardItem (list view)
- If `front_image_url` exists, show 40px thumbnail on the left before the text
- Text wraps next to the thumbnail

### SwipeableCard (study mode)
- If image exists: show image above text, `resizeMode="contain"`, max height 200px
- If only image (no text): center image on card face
- If only text (no image): current behavior unchanged
- 3D flip still works — back face shows back_image_url if present

### MatchTile
- If `front_image_url` exists, show small thumbnail (24px) above the text
- Reduce text lines to accommodate

### LearnQuestion
- If question card has `front_image_url`, show image in prompt area above the question text

## AI Generation
- No changes — AI flashcards are text-only
- GenerateFlashcardsModal review screen shows note: "You can add images after saving"

## Export/Import
- Export includes `front_image_url` and `back_image_url` fields
- Import ignores image URLs (they're server-specific)

## Cleanup
- When flashcard is deleted, also delete its images from storage
- Add cleanup to `deleteFlashcard` in supabaseService.ts

## Implementation phases
1. Migration + storage bucket + upload service
2. AddFlashcardModal with image picker + upload
3. Display in FlashcardItem + SwipeableCard
4. Display in MatchTile + LearnQuestion
