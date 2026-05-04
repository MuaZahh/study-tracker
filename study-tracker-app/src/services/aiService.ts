import * as Sentry from '@sentry/react-native';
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
    throw new Error('Your session has expired. Please close this screen and sign in again.');
  }
  if (req.pdfBase64) {
    if (__DEV__) console.log('[aiService] PDF base64 size:', (req.pdfBase64.length / 1024 / 1024).toFixed(2) + ' MB');
  }

  const url = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/generate-flashcards`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);

  let response: Response;
  try {
    response = await fetch(url, {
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
        ...(req.cardCount !== undefined ? { card_count: req.cardCount } : {}),
      }),
      signal: controller.signal,
    });
  } catch (networkErr) {
    // Distinguish timeout from generic network failure — a 60s abort usually
    // means the PDF is large or the AI is slow, not a broken connection.
    if (networkErr instanceof Error && networkErr.name === 'AbortError') {
      if (__DEV__) console.warn('[aiService] Request timed out after 60s');
      throw new Error('Generation took too long. Try with less content or a smaller PDF.');
    }
    if (__DEV__) console.warn('[aiService] Network error:', networkErr);
    throw new Error('Please check your internet connection and try again.');
  } finally {
    clearTimeout(timeout);
  }

  if (__DEV__) console.log('[aiService] Edge Function responded:', response.status);

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const serverMsg: string = body.error ?? '';
    const status = response.status;

    if (status === 402) {
      // Expected: credit/cap limits — warn, not error
      if (__DEV__) console.warn('[aiService] Credit limit reached:', serverMsg);
      // Distinguish pro monthly cap from free credit exhaustion
      if (serverMsg.includes('monthly limit') || serverMsg.includes('monthly generation')) {
        throw new Error(
          "You've reached your monthly generation limit (40/month). Purchase credit packs for additional generations.",
        );
      }
      throw new Error(
        "You've used all your free generations this month. Purchase credits or subscribe to Recall+ for more.",
      );
    }

    if (status === 422) {
      // Expected: content too short / AI couldn't generate — warn, not error
      if (__DEV__) console.warn('[aiService] Content issue (422):', serverMsg);
      if (serverMsg.toLowerCase().includes('short') || serverMsg.toLowerCase().includes('required')) {
        throw new Error(
          'Please provide more content to generate flashcards from. Try pasting at least a paragraph of study material.',
        );
      }
      throw new Error(
        "We couldn't generate flashcards from this content. Try providing more detailed study material.",
      );
    }

    if (status === 429) {
      // Expected: rate limit — warn, not error
      if (__DEV__) console.warn('[aiService] Rate limited (429):', serverMsg);
      throw new Error(serverMsg || 'Please wait a few seconds before generating again.');
    }

    if (status === 503) {
      // Expected: AI service busy — warn, not error
      if (__DEV__) console.warn('[aiService] AI service unavailable (503)');
      throw new Error('Our AI service is temporarily busy. Please try again in a moment.');
    }

    if (status === 401) {
      // Expected: JWT expired between refreshSession and fetch, or RLS change
      if (__DEV__) console.warn('[aiService] Session expired mid-request (401)');
      throw new Error('Your session expired. Please close this screen and sign in again.');
    }

    // Unexpected failure
    if (__DEV__) console.error('[aiService] Unexpected error response:', status, body);
    const unexpectedErr = new Error(serverMsg || 'AI generation failed. Please try again.');
    Sentry.captureException(unexpectedErr, { extra: { status, serverMsg } });
    throw unexpectedErr;
  }

  const data = await response.json();
  if (!Array.isArray(data.cards)) {
    throw new Error('Something went wrong while generating your flashcards. Please try again.');
  }

  // Validate each card at the client boundary — defense-in-depth against
  // malformed responses (edge function validates too, but network is untrusted).
  const validCards: GeneratedCard[] = data.cards.filter(
    (c: unknown): c is GeneratedCard =>
      typeof c === 'object' &&
      c !== null &&
      typeof (c as GeneratedCard).front === 'string' &&
      (c as GeneratedCard).front.trim().length > 0 &&
      typeof (c as GeneratedCard).back === 'string' &&
      (c as GeneratedCard).back.trim().length > 0,
  );

  if (validCards.length === 0) {
    throw new Error(
      "We couldn't generate flashcards from this content. Try providing more detailed study material.",
    );
  }

  if (__DEV__) console.log('[aiService] Generated', validCards.length, 'valid cards (of', data.cards.length, 'returned)');
  return validCards;
}
