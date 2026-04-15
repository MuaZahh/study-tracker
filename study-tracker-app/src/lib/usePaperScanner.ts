import * as Sentry from '@sentry/react-native';

// Hook for scanning past paper codes from photos using device camera + OCR.
// Supports all major exam boards:
//
// Cambridge (CAIE):  9702/42/M/J/23         — full code with session+year embedded
// Edexcel UK:        1MA1/1H, 9PH0/01       — code only, date printed separately
// Edexcel Int'l:     WPH11/01, 4MA1/1CR     — code only, date printed separately
// AQA:              8461/1H, 8464/B/1H      — code only, date printed separately
// AQA internal:     IB/M/Jun23/8461/1       — contains session+year
// OCR:              H556/01, J277/01        — code only, date printed separately
// Eduqas:           C300U10-1               — code only, date printed separately
// WJEC:             1234/5678/01            — code only, date printed separately
// IB:               N23/4/PHYSI/HP2/...     — session embedded (N=Nov, M=May)
// SQA:              X757/77/01              — code only, date printed separately

import { useState, useCallback } from 'react';
import * as ImagePicker from 'expo-image-picker';
import type { PastPaper } from '@/src/types/database';

// Lazy import — this native module isn't available in Expo Go.
// Requiring at call-time prevents the bundler from crashing when the
// package isn't installed.
function getTextRecognition() {
  try {
    return require('@react-native-ml-kit/text-recognition').default;
  } catch {
    return null;
  }
}

export interface ScanResult {
  session: PastPaper['session'] | null;
  year: number | null;
  paperNumber: string | null;
  subjectCode: string | null;
}

export interface PaperScannerState {
  readonly scanning: boolean;
  readonly scan: () => Promise<ScanResult | null>;
}

// ── Year parsing ─────────────────────────────────────────────────────────────

function toFullYear(yearStr: string): number | null {
  const num = parseInt(yearStr, 10);
  if (isNaN(num)) return null;
  if (num >= 1900) return num;
  if (num >= 50) return 1900 + num;
  return 2000 + num;
}

// ── Session from month text ──────────────────────────────────────────────────

function sessionFromMonth(month: string): PastPaper['session'] | null {
  const m = month.toLowerCase().slice(0, 3);
  if (m === 'jan') return 'JAN';
  if (m === 'feb' || m === 'mar') return 'FM';
  if (m === 'may' || m === 'jun') return 'MJ';
  if (m === 'oct' || m === 'nov') return 'ON';
  return null;
}

// ── Strategy 1: Cambridge CAIE ───────────────────────────────────────────────
// 9702/42/M/J/23, 0620/11/O/N/22, 9709/32/F/M/23

const CAIE_REGEX = /(\d{4,5})\s*\/\s*(\d{1,2})\s*\/\s*([A-Za-z])\s*\/\s*([A-Za-z])\s*\/\s*(\d{2,4})/;

function tryCaie(text: string): ScanResult | null {
  const match = text.match(CAIE_REGEX);
  if (!match) return null;
  const [, subjectCode, paperNum, s1, s2, yearStr] = match;
  const combined = (s1 + s2).toUpperCase();
  let session: PastPaper['session'] | null = null;
  if (combined === 'MJ') session = 'MJ';
  else if (combined === 'ON') session = 'ON';
  else if (combined === 'FM') session = 'FM';
  if (!session) return null;
  const year = toFullYear(yearStr);
  if (!year) return null;
  return { subjectCode, paperNumber: paperNum, session, year };
}

// ── Strategy 2: AQA internal reference ───────────────────────────────────────
// IB/M/Jun23/8461/1 or IB/G/Nov22/7408/1

const AQA_INTERNAL_REGEX = /[A-Z]{2}\/[A-Z]\/(Jan|Feb|Mar|Jun|Nov)(\d{2})\/(\d{4,5})(?:\/[A-Z])?\/(\d{1,2}[A-Z]?)/i;

function tryAqaInternal(text: string): ScanResult | null {
  const match = text.match(AQA_INTERNAL_REGEX);
  if (!match) return null;
  const [, monthStr, yearStr, subjectCode, paperNum] = match;
  const session = sessionFromMonth(monthStr);
  const year = toFullYear(yearStr);
  return { subjectCode, paperNumber: paperNum, session, year };
}

// ── Strategy 3: IB ───────────────────────────────────────────────────────────
// N23/4/PHYSI/HP2/ENG/TZ0/XX — N=November, M=May

const IB_REGEX = /([NM])(\d{2})\/\d\/([A-Z]{3,6})\/([HS]P\d)/;

function tryIb(text: string): ScanResult | null {
  const match = text.match(IB_REGEX);
  if (!match) return null;
  const [, sessionLetter, yearStr, subjectCode, paperPart] = match;
  const session: PastPaper['session'] = sessionLetter.toUpperCase() === 'N' ? 'ON' : 'MJ';
  const year = toFullYear(yearStr);
  const paperNumber = paperPart; // e.g. HP2
  return { subjectCode, paperNumber, session, year };
}

// ── Strategy 4: Board-specific code patterns (no embedded session) ───────────
// These just extract the paper code. Session+year come from date text search.

// Edexcel UK: 1MA1/1H, 9PH0/01, 1BI0/1F
const EDEXCEL_UK_REGEX = /(\d[A-Z]{2,4}\d)\s*\/\s*(\d{1,2}[A-Z]?)/;
// Edexcel International: WPH11/01, WMA11/01
const EDEXCEL_INTL_REGEX = /(W[A-Z]{2,3}\d{2})\s*\/\s*(\d{2})/;
// AQA: 8461/1H, 8300/1F, 8464/B/1H
const AQA_REGEX = /(\d{4,5})(?:\s*\/\s*[A-Z])?\s*\/\s*(\d{1,2}[A-Z]?)/;
// OCR: H556/01, J277/01
const OCR_REGEX = /([HJR]\d{3})\s*\/\s*(\d{2})/;
// Eduqas: C300U10-1, A100U10-1
const EDUQAS_REGEX = /([A-Z]\d{3}U\d{2})-(\d)/;
// SQA: X757/77/01
const SQA_REGEX = /([A-Z]\d{3})\/(\d{2})\/(\d{2})/;

interface CodeMatch {
  subjectCode: string;
  paperNumber: string;
}

function tryBoardCodes(text: string): CodeMatch | null {
  // Try each board pattern — order matters (most specific first)
  const patterns: [RegExp, (m: RegExpMatchArray) => CodeMatch][] = [
    [OCR_REGEX, (m) => ({ subjectCode: m[1], paperNumber: m[2] })],
    [EDUQAS_REGEX, (m) => ({ subjectCode: m[1], paperNumber: m[2] })],
    [EDEXCEL_INTL_REGEX, (m) => ({ subjectCode: m[1], paperNumber: m[2] })],
    [EDEXCEL_UK_REGEX, (m) => ({ subjectCode: m[1], paperNumber: m[2] })],
    [SQA_REGEX, (m) => ({ subjectCode: m[1], paperNumber: `${m[2]}/${m[3]}` })],
    // AQA last — its pattern is the most generic (just digits/digits)
    [AQA_REGEX, (m) => ({ subjectCode: m[1], paperNumber: m[2] })],
  ];

  for (const [regex, extract] of patterns) {
    const match = text.match(regex);
    if (match) return extract(match);
  }
  return null;
}

// ── Date text search ─────────────────────────────────────────────────────────
// Finds "June 2023", "November 2022", "January 2024" etc. in OCR output

const DATE_REGEX = /\b(January|February|March|May|June|October|November|Jan|Feb|Mar|Jun|Oct|Nov)\s+(\d{4})\b/i;
// Also try "Summer 2023" / "Winter 2023" (WJEC/Eduqas)
const SEASON_REGEX = /\b(Summer|Winter|Autumn|Spring)\s+(\d{4})\b/i;

interface DateMatch {
  session: PastPaper['session'];
  year: number;
}

function findDateInText(text: string): DateMatch | null {
  // Try month + year first
  const dateMatch = text.match(DATE_REGEX);
  if (dateMatch) {
    const session = sessionFromMonth(dateMatch[1]);
    const year = parseInt(dateMatch[2], 10);
    if (session && !isNaN(year)) return { session, year };
  }

  // Try season + year (WJEC)
  const seasonMatch = text.match(SEASON_REGEX);
  if (seasonMatch) {
    const season = seasonMatch[1].toLowerCase();
    const year = parseInt(seasonMatch[2], 10);
    if (isNaN(year)) return null;
    if (season === 'summer' || season === 'spring') return { session: 'MJ', year };
    if (season === 'winter' || season === 'autumn') return { session: 'ON', year };
  }

  return null;
}

// ── Combined search ──────────────────────────────────────────────────────────

function searchLines(text: string, fn: (line: string) => ScanResult | null): ScanResult | null {
  // Full text
  const full = fn(text);
  if (full) return full;
  // Line by line
  const lines = text.split('\n');
  for (const line of lines) {
    const r = fn(line);
    if (r) return r;
  }
  // Adjacent lines joined
  for (let i = 0; i < lines.length - 1; i++) {
    const r = fn(lines[i] + ' ' + lines[i + 1]);
    if (r) return r;
  }
  return null;
}

function findPaperData(fullText: string): ScanResult | null {
  // Strategy 1: Cambridge CAIE (most specific — has everything in one code)
  const caie = searchLines(fullText, tryCaie);
  if (caie) return caie;

  // Strategy 2: AQA internal reference (IB/M/Jun23/8461/1)
  const aqaInt = searchLines(fullText, tryAqaInternal);
  if (aqaInt) return aqaInt;

  // Strategy 3: IB (N23/4/PHYSI/HP2/...)
  const ib = searchLines(fullText, tryIb);
  if (ib) return ib;

  // Strategy 4: Board-specific code + separate date text
  const code = tryBoardCodes(fullText);
  const date = findDateInText(fullText);

  if (code) {
    return {
      subjectCode: code.subjectCode,
      paperNumber: code.paperNumber,
      session: date?.session ?? null,
      year: date?.year ?? null,
    };
  }

  // Strategy 5: Just a date (user might have scanned part of the page)
  if (date) {
    return {
      subjectCode: null,
      paperNumber: null,
      session: date.session,
      year: date.year,
    };
  }

  return null;
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function usePaperScanner(): PaperScannerState {
  const [scanning, setScanning] = useState(false);

  const scan = useCallback(async (): Promise<ScanResult | null> => {
    setScanning(true);

    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') return null;

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsEditing: false,
      });

      if (result.canceled || !result.assets?.[0]?.uri) return null;

      const TextRecognition = getTextRecognition();
      if (!TextRecognition) {
        if (__DEV__) console.warn('[usePaperScanner] @react-native-ml-kit/text-recognition not available — requires a native build');
        return null;
      }

      const recognitionResult = await TextRecognition.recognize(result.assets[0].uri);
      const fullText = recognitionResult.text;

      if (!fullText || fullText.trim().length === 0) return null;

      if (__DEV__) console.log('[usePaperScanner] OCR text:', fullText.slice(0, 300));

      return findPaperData(fullText);
    } catch (err) {
      if (__DEV__) console.warn('[usePaperScanner] scan failed:', err);
      Sentry.captureException(err, { tags: { location: 'usePaperScanner.scan' } });
      return null;
    } finally {
      setScanning(false);
    }
  }, []);

  return { scanning, scan };
}
