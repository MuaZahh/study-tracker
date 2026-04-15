/**
 * Image upload service for flashcard images.
 *
 * Handles picking images (camera/library) and uploading/deleting
 * them from Supabase Storage bucket `flashcard-images`.
 *
 * NOTE: Requires `expo-image-picker` — install via:
 *   npx expo install expo-image-picker
 */

import * as FileSystem from 'expo-file-system/legacy';

import { supabase } from '@/src/lib/supabase';

// Lazy-import ImagePicker to avoid crash when native module isn't available (e.g. Expo Go on Android)
let ImagePicker: typeof import('expo-image-picker') | null = null;
async function getImagePicker() {
  if (!ImagePicker) {
    try {
      ImagePicker = await import('expo-image-picker');
    } catch {
      throw new Error('expo-image-picker is not available in this build');
    }
  }
  return ImagePicker;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ImageSource = 'camera' | 'library';
export type FlashcardSide = 'front' | 'back';

export interface PickedImage {
  readonly uri: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const BUCKET = 'flashcard-images';
const IMAGE_QUALITY = 0.7;
const MAX_IMAGE_DIMENSION = 1024;
const SIGNED_URL_EXPIRY_SECONDS = 60 * 60 * 24 * 7; // 7 days

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Decode a standard base64 string into an ArrayBuffer.
 * Uses only built-in JS — no external packages.
 */
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

  // Strip any padding
  const cleaned = base64.replace(/=+$/, '');
  const length = (cleaned.length * 3) >> 2;
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);

  let byteIndex = 0;
  for (let i = 0; i < cleaned.length; i += 4) {
    const a = chars.indexOf(cleaned[i]);
    const b = chars.indexOf(cleaned[i + 1]);
    const c = chars.indexOf(cleaned[i + 2]);
    const d = chars.indexOf(cleaned[i + 3]);

    const combined = (a << 18) | (b << 12) | (c << 6) | d;

    bytes[byteIndex++] = (combined >> 16) & 0xff;
    if (byteIndex < length) bytes[byteIndex++] = (combined >> 8) & 0xff;
    if (byteIndex < length) bytes[byteIndex++] = combined & 0xff;
  }

  return buffer;
}

/**
 * Build the storage path for a flashcard image.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildStoragePath(
  userId: string,
  flashcardId: string,
  side: FlashcardSide,
): string {
  if (!UUID_RE.test(userId) || !UUID_RE.test(flashcardId)) {
    throw new Error('Invalid path parameters');
  }
  return `${userId}/${flashcardId}/${side}.jpg`;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Launch the device camera or photo library and return the selected image URI.
 * Returns `null` if the user cancels or denies permission.
 */
export async function pickImage(
  source: ImageSource,
): Promise<PickedImage | null> {
  const picker = await getImagePicker();

  // Request permission before launching — returns null if denied rather than throwing
  const permissionRequest =
    source === 'camera'
      ? picker.requestCameraPermissionsAsync
      : picker.requestMediaLibraryPermissionsAsync;

  const { status } = await permissionRequest();
  if (status !== 'granted') {
    return null;
  }

  const launcher =
    source === 'camera'
      ? picker.launchCameraAsync
      : picker.launchImageLibraryAsync;

  const result = await launcher({
    mediaTypes: ['images'],
    quality: IMAGE_QUALITY,
    allowsEditing: true,
    aspect: [1, 1],
    exif: false,
  });

  if (result.canceled || result.assets.length === 0) {
    return null;
  }

  return { uri: result.assets[0].uri };
}

/**
 * Upload a local image to Supabase Storage under the `flashcard-images` bucket.
 *
 * Path: `{userId}/{flashcardId}/{side}.jpg`
 *
 * Returns the public URL of the uploaded image.
 * Throws on failure.
 */
export async function uploadFlashcardImage(
  userId: string,
  flashcardId: string,
  side: FlashcardSide,
  localUri: string,
): Promise<string> {
  if (!userId || !flashcardId || !localUri) {
    throw new Error('uploadFlashcardImage: missing required parameters');
  }

  // Read the file as base64
  const base64 = await FileSystem.readAsStringAsync(localUri, {
    encoding: 'base64' as const,
  });

  if (!base64) {
    throw new Error('uploadFlashcardImage: failed to read file as base64');
  }

  // Convert to ArrayBuffer for Supabase upload
  const arrayBuffer = base64ToArrayBuffer(base64);

  const storagePath = buildStoragePath(userId, flashcardId, side);

  // Upload (upsert to allow overwriting existing images)
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, arrayBuffer, {
      contentType: 'image/jpeg',
      upsert: true,
    });

  if (uploadError) {
    throw new Error(
      `uploadFlashcardImage: upload failed — ${uploadError.message}`,
    );
  }

  // Generate a signed URL (bucket is private)
  const { data: signedData, error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);

  if (signError || !signedData?.signedUrl) {
    throw new Error(
      `uploadFlashcardImage: failed to generate signed URL — ${signError?.message ?? 'unknown error'}`,
    );
  }

  return signedData.signedUrl;
}

/**
 * Generate a fresh signed URL for an existing flashcard image.
 * Extracts the storage path from a signed or public URL and creates
 * a new 7-day signed URL. Returns null if path extraction or signing fails.
 */
export async function refreshSignedUrl(
  oldUrl: string,
): Promise<string | null> {
  // Match the storage path after the bucket name in both public and signed URL formats:
  //   /object/public/flashcard-images/<path>
  //   /object/sign/flashcard-images/<path>?token=...
  const pathMatch = oldUrl.match(/flashcard-images\/(.+?)(?:\?|$)/);
  if (!pathMatch) return null;

  const storagePath = decodeURIComponent(pathMatch[1]);
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/**
 * Delete a flashcard image from Supabase Storage.
 * Silently succeeds if the file does not exist.
 * Throws on unexpected errors.
 */
export async function deleteFlashcardImage(
  userId: string,
  flashcardId: string,
  side: FlashcardSide,
): Promise<void> {
  if (!userId || !flashcardId) {
    throw new Error('deleteFlashcardImage: missing required parameters');
  }

  const storagePath = buildStoragePath(userId, flashcardId, side);

  const { error } = await supabase.storage
    .from(BUCKET)
    .remove([storagePath]);

  if (error) {
    throw new Error(
      `deleteFlashcardImage: delete failed — ${error.message}`,
    );
  }
}
