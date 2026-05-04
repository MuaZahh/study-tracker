import * as DocumentPicker from 'expo-document-picker';
import { readAsStringAsync, copyAsync, cacheDirectory, EncodingType } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

// ── Types ───────────────────────────────────────────────────────────────────

export interface PdfPickResult {
  base64: string;
  name: string;
  size: number;
}

// Distinct, user-facing error categories so the modal can surface a specific,
// actionable message instead of a generic "Failed to read PDF".
export type PdfErrorCode =
  | 'too-large'
  | 'too-small'
  | 'unreadable'
  | 'not-a-pdf'
  | 'encrypted'
  | 'scanned-no-text';

export class PdfPickError extends Error {
  readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = 'PdfPickError';
    this.code = code;
  }
}

// ── Constants ───────────────────────────────────────────────────────────────

const MAX_SIZE_MB = 20;
const MIN_SIZE_BYTES = 200; // A real PDF's header + xref is always larger than this
// Base64 of "%PDF-" — covers both "%PDF-1.x" and "%PDF-2.x" variants.
const PDF_BASE64_MAGIC_PREFIX = 'JVBERi0';
// Sample the first N base64 chars (~1MB decoded) for text-layer heuristics.
// Large enough to see font/text operators in any non-trivial document.
const TEXT_HEURISTIC_SAMPLE_CHARS = 1_400_000;

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * On Android, DocumentPicker may return a `content://` URI even when
 * `copyToCacheDirectory: true` is set. `readAsStringAsync` from the legacy
 * file-system module requires a `file://` URI and throws
 * `IllegalArgumentException: You must pass a valid URI and observer` when
 * given a `content://` URI.
 *
 * This helper explicitly copies the file to a local cache path whenever the
 * URI is not already a `file://` URI, ensuring a stable path that all
 * file-system APIs can read.
 */
async function resolveToFileUri(uri: string, filename: string): Promise<string> {
  if (Platform.OS !== 'android' || uri.startsWith('file://')) {
    return uri;
  }

  if (!cacheDirectory) throw new Error('Device cache unavailable. Please restart the app.');
  const localUri = `${cacheDirectory}pdf_import_${Date.now()}_${filename}`;
  await copyAsync({ from: uri, to: localUri });
  return localUri;
}

/**
 * Lightweight check of the file's magic bytes via its base64 prefix.
 * A genuine PDF's first bytes decode to "%PDF-". Catches:
 *   - Renamed .txt/.docx masquerading as .pdf
 *   - Download errors producing truncated/corrupted bodies
 *   - Files with wrong MIME but matching extension
 */
function looksLikePdf(base64: string): boolean {
  return base64.startsWith(PDF_BASE64_MAGIC_PREFIX);
}

/**
 * Heuristic detection of a usable text layer.
 *
 * PDFs with extractable text contain text-showing operators (`Tj`, `TJ`) and
 * font resource references (`/Font`). Scanned/image-only PDFs are almost
 * entirely `/Image` XObjects with no text operators at all.
 *
 * We decode a leading slice of the base64 to a binary string (atob is
 * available in Hermes/React Native) and scan for these markers. This is a
 * probabilistic check — it won't perfectly classify every edge case, but it
 * reliably catches the common "I scanned my textbook" situation where the
 * AI would otherwise fail downstream with a confusing "content too short".
 *
 * Also detects password-protected PDFs via the `/Encrypt` dictionary.
 */
function analyzePdfContent(base64: string): {
  encrypted: boolean;
  hasTextLayer: boolean;
} {
  // Take a bounded slice so giant PDFs don't allocate hundreds of MB.
  const slice = base64.slice(0, TEXT_HEURISTIC_SAMPLE_CHARS);

  let decoded: string;
  try {
    // Normalize base64 padding defensively; atob throws on malformed input.
    const padded = slice + '==='.slice((slice.length + 3) % 4);
    decoded = globalThis.atob(padded);
  } catch {
    // If we can't decode, treat as unreadable rather than crashing.
    return { encrypted: false, hasTextLayer: false };
  }

  const encrypted = decoded.includes('/Encrypt');

  // Any one of these markers is enough to assume a text layer exists.
  // `BT` / `ET` delimit text objects; `Tj` / `TJ` show glyphs; `/Font`
  // appears in resource dictionaries whenever text is used.
  const hasTextLayer =
    decoded.includes('/Font') ||
    / Tj\b/.test(decoded) ||
    / TJ\b/.test(decoded) ||
    /\bBT\s/.test(decoded);

  return { encrypted, hasTextLayer };
}

// ── Picker ──────────────────────────────────────────────────────────────────

export async function pickAndReadPdf(): Promise<PdfPickResult | null> {
  let result: DocumentPicker.DocumentPickerResult;
  try {
    result = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });
  } catch {
    throw new PdfPickError(
      'unreadable',
      "Couldn't open the file picker. Please try again.",
    );
  }

  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];
  const sizeBytes = asset.size ?? 0;
  const fileSizeMB = sizeBytes / (1024 * 1024);

  if (fileSizeMB > MAX_SIZE_MB) {
    throw new PdfPickError(
      'too-large',
      `PDF is too large (${fileSizeMB.toFixed(1)}MB). Maximum is ${MAX_SIZE_MB}MB.`,
    );
  }

  if (sizeBytes > 0 && sizeBytes < MIN_SIZE_BYTES) {
    throw new PdfPickError(
      'too-small',
      "This PDF looks empty or corrupted. Please try a different file.",
    );
  }

  let fileUri: string;
  try {
    fileUri = await resolveToFileUri(asset.uri, asset.name);
  } catch {
    throw new PdfPickError(
      'unreadable',
      "Couldn't access this PDF. Try moving it out of cloud storage (e.g. iCloud, Drive) and picking it again.",
    );
  }

  let base64: string;
  try {
    base64 = await readAsStringAsync(fileUri, {
      encoding: EncodingType.Base64,
    });
  } catch {
    throw new PdfPickError(
      'unreadable',
      "Couldn't read this PDF. The file may be corrupted or still downloading from the cloud.",
    );
  }

  if (!base64 || base64.length < 32) {
    throw new PdfPickError(
      'too-small',
      "This PDF looks empty or corrupted. Please try a different file.",
    );
  }

  if (!looksLikePdf(base64)) {
    throw new PdfPickError(
      'not-a-pdf',
      "That file doesn't look like a PDF. Check the file and try again.",
    );
  }

  const { encrypted, hasTextLayer } = analyzePdfContent(base64);

  if (encrypted) {
    throw new PdfPickError(
      'encrypted',
      "This PDF is password-protected. Please remove the password and try again.",
    );
  }

  if (!hasTextLayer) {
    throw new PdfPickError(
      'scanned-no-text',
      "This PDF looks like scanned images. Recall can't read text from images yet — try pasting the text directly.",
    );
  }

  return {
    base64,
    name: asset.name,
    size: sizeBytes,
  };
}
