import * as DocumentPicker from 'expo-document-picker';
import { readAsStringAsync, EncodingType } from 'expo-file-system/legacy';

// ── Types ───────────────────────────────────────────────────────────────────

export interface PdfPickResult {
  base64: string;
  name: string;
  size: number;
}

// ── Constants ───────────────────────────────────────────────────────────────

const MAX_SIZE_MB = 20;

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

  const base64 = await readAsStringAsync(asset.uri, {
    encoding: EncodingType.Base64,
  });

  return {
    base64,
    name: asset.name,
    size: asset.size ?? 0,
  };
}
