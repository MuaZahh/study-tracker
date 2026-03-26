import * as DocumentPicker from 'expo-document-picker';
import { readAsStringAsync, copyAsync, cacheDirectory, EncodingType } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

// ── Types ───────────────────────────────────────────────────────────────────

export interface PdfPickResult {
  base64: string;
  name: string;
  size: number;
}

// ── Constants ───────────────────────────────────────────────────────────────

const MAX_SIZE_MB = 20;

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

// ── Picker ──────────────────────────────────────────────────────────────────

export async function pickAndReadPdf(): Promise<PdfPickResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/pdf',
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];
  const fileSizeMB = (asset.size ?? 0) / (1024 * 1024);

  if (fileSizeMB > MAX_SIZE_MB) {
    throw new Error(
      `PDF is too large (${fileSizeMB.toFixed(1)}MB). Maximum is ${MAX_SIZE_MB}MB.`,
    );
  }

  const fileUri = await resolveToFileUri(asset.uri, asset.name);

  const base64 = await readAsStringAsync(fileUri, {
    encoding: EncodingType.Base64,
  });

  return {
    base64,
    name: asset.name,
    size: asset.size ?? 0,
  };
}
