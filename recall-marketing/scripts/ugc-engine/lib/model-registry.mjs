import { creativePath } from "./paths.mjs";
import { readJson } from "./json-file.mjs";

export function loadModelRegistry(filePath = creativePath("model-registry.json")) {
  return readJson(filePath);
}

export function resolveModel(registry, dottedPath) {
  const parts = dottedPath.split(".");
  let current = registry;
  for (const part of parts) {
    current = current?.[part];
    if (current == null) {
      throw new Error(`No model registry entry for ${dottedPath}`);
    }
  }
  return current;
}
