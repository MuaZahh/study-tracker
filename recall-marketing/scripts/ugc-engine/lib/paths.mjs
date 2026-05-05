import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const UGC_ENGINE_ROOT = path.resolve(__dirname, "..");
export const SCRIPTS_ROOT = path.resolve(UGC_ENGINE_ROOT, "..");
export const RECALL_MARKETING_ROOT = path.resolve(SCRIPTS_ROOT, "..");
export const CREATIVE_ROOT = path.join(RECALL_MARKETING_ROOT, "creative");
export const OUT_ROOT = path.join(RECALL_MARKETING_ROOT, "out", "ugc-engine");

export function creativePath(...parts) {
  return path.join(CREATIVE_ROOT, ...parts);
}

export function outPath(...parts) {
  return path.join(OUT_ROOT, ...parts);
}

export function resolveMarketingPath(filePath) {
  if (path.isAbsolute(filePath)) {
    return filePath;
  }
  return path.resolve(RECALL_MARKETING_ROOT, filePath);
}
