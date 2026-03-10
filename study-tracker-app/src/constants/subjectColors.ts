const FROSTED_GLASS = 'rgba(255, 255, 255, 0.05)';

const SUBJECT_COLORS = [
  { accent: '#4A93FF', bg: FROSTED_GLASS },  // Focus Blue (design system default)
  { accent: '#34D399', bg: FROSTED_GLASS },  // Green
  { accent: '#5EEAD4', bg: FROSTED_GLASS },  // Teal
  { accent: '#C084FC', bg: FROSTED_GLASS },  // Purple
  { accent: '#FB923C', bg: FROSTED_GLASS },  // Orange
  { accent: '#F87171', bg: FROSTED_GLASS },  // Red
  { accent: '#FBBF24', bg: FROSTED_GLASS },  // Yellow
] as const;

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getSubjectColorIndex(name: string): number {
  return hashString(name.toLowerCase()) % SUBJECT_COLORS.length;
}

export function getSubjectColor(name: string) {
  return SUBJECT_COLORS[getSubjectColorIndex(name)];
}

/** Resolve the accent color for a subject, checking custom_color → color_index → name hash */
export function resolveSubjectAccent(subject: { name: string; color_index?: number | null; custom_color?: string | null }): { accent: string; bg: string } {
  if (subject.custom_color) return { accent: subject.custom_color, bg: FROSTED_GLASS };
  if (subject.color_index != null && SUBJECT_COLORS[subject.color_index]) return SUBJECT_COLORS[subject.color_index];
  return getSubjectColor(subject.name);
}

/** Index 0 is the default color assigned to new subjects — hidden from the picker UI */
export const DEFAULT_COLOR_INDEX = 0;

/** Preset colors shown in the color picker (excludes the default) */
export const PICKER_COLORS = SUBJECT_COLORS.filter((_, i) => i !== DEFAULT_COLOR_INDEX);

export { SUBJECT_COLORS, FROSTED_GLASS };
