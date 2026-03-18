import { supabase, SUPABASE_ANON_KEY } from '@/src/lib/supabase';

// ── Types ───────────────────────────────────────────────────────────────────

export interface GeneratedCard {
  front: string;
  back: string;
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
  console.log('[aiService] generateFlashcards called', { type: req.type, subject: req.subjectName, chapter: req.chapterName });

  // refreshSession ensures we have a valid, non-expired token
  const { data: { session }, error: sessionError } = await supabase.auth.refreshSession();
  if (sessionError || !session) {
    console.error('[aiService] Session refresh failed:', sessionError?.message);
    throw new Error('Session expired. Please sign in again.');
  }
  console.log('[aiService] Session OK, token prefix:', session.access_token.substring(0, 20) + '...');
  console.log('[aiService] SUPABASE_ANON_KEY imported:', SUPABASE_ANON_KEY?.substring(0, 30) + '...');
  console.log('[aiService] process.env direct:', process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.substring(0, 30) + '...');
  console.log('[aiService] key starts with eyJ?', SUPABASE_ANON_KEY?.startsWith('eyJ'));
  if (req.pdfBase64) {
    console.log('[aiService] PDF base64 size:', (req.pdfBase64.length / 1024 / 1024).toFixed(2) + ' MB');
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

  console.log('[aiService] Edge Function responded:', response.status);

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    console.error('[aiService] Error response:', response.status, body);
    throw new Error(body.error ?? 'AI generation failed. Please try again.');
  }

  const data = await response.json();
  console.log('[aiService] Generated', data.cards?.length ?? 0, 'cards');
  return data.cards;
}
