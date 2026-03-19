import { supabase, SUPABASE_ANON_KEY } from '@/src/lib/supabase';

// ── Types ───────────────────────────────────────────────────────────────────

export interface GeneratedCard {
  front: string;
  back: string;
  distractors?: string[];
}

interface GenerateRequest {
  type: 'text' | 'pdf';
  content?: string;
  pdfBase64?: string;
  subjectName: string;
  chapterName: string;
  cardCount?: number;
}

// ── Service ─────────────────────────────────────────────────────────────────

export async function generateFlashcards(req: GenerateRequest): Promise<GeneratedCard[]> {
  if (__DEV__) console.log('[aiService] generateFlashcards called', { type: req.type, subject: req.subjectName, chapter: req.chapterName });

  // refreshSession ensures we have a valid, non-expired token
  const { data: { session }, error: sessionError } = await supabase.auth.refreshSession();
  if (sessionError || !session) {
    if (__DEV__) console.error('[aiService] Session refresh failed:', sessionError?.message);
    throw new Error('Session expired. Please sign in again.');
  }
  if (req.pdfBase64) {
    if (__DEV__) console.log('[aiService] PDF base64 size:', (req.pdfBase64.length / 1024 / 1024).toFixed(2) + ' MB');
  }

  const url = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-flashcards`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'apikey': SUPABASE_ANON_KEY!,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: req.type,
      content: req.content,
      pdf_base64: req.pdfBase64,
      subject_name: req.subjectName,
      chapter_name: req.chapterName,
      card_count: req.cardCount ?? 12,
    }),
  });

  if (__DEV__) console.log('[aiService] Edge Function responded:', response.status);

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    if (__DEV__) console.warn('[aiService] Non-OK response:', response.status, body);
    // Map to user-friendly messages
    const serverMsg: string = body.error ?? '';
    if (response.status === 422) {
      // Claude couldn't generate cards — content issue, not a crash
      throw new Error('Could not generate flashcards from this content. Try adding more detail or pasting your notes directly.');
    }
    throw new Error(serverMsg || 'AI generation failed. Please try again.');
  }

  const data = await response.json();
  if (__DEV__) console.log('[aiService] Generated', data.cards?.length ?? 0, 'cards');
  return data.cards;
}
