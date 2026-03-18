import {
  // Math & Science
  Calculator, Atom, Flask, Microscope, Dna,
  // Biology & Nature
  Leaf,
  // Languages & Literature
  Translate, BookOpen, BookBookmark, Notebook, Pen,
  // History & Geography
  Bank, Globe, MapTrifold,
  // Computer Science
  Code,
  // Economics & Business
  TrendUp,
  // Art & Music
  Palette, MusicNote,
  // Misc Academic
  GraduationCap, Brain,
  type Icon,
} from 'phosphor-react-native';

/** Core icon set — keyed by the icon_name stored in the DB (~20 icons) */
export const ICON_MAP: Record<string, Icon> = {
  // Math & Science
  Calculator,
  Atom,
  FlaskConical: Flask,
  Microscope,
  Dna,
  // Biology
  Leaf,
  // Languages & Literature
  Languages: Translate,
  BookOpen,
  BookMarked: BookBookmark,
  Notebook,
  Pen,
  // History & Geography
  Landmark: Bank,
  Globe,
  Map: MapTrifold,
  // Computer Science
  Code,
  // Economics & Business
  TrendingUp: TrendUp,
  // Art & Music
  Palette,
  Music: MusicNote,
  // Misc Academic
  GraduationCap,
  Brain,
};

/** All valid icon names — exported for the edge function */
export const ICON_NAMES = Object.keys(ICON_MAP);

/** Default/placeholder icon when nothing matches */
export const DEFAULT_ICON: Icon = BookOpen;
export const DEFAULT_ICON_NAME = 'BookOpen';

/** Keyword → icon_name mapping for instant local detection. Order matters — first match wins. */
const ICON_KEYWORDS: [string, string[]][] = [
  ['Calculator', ['math', 'maths', 'mathematics', 'calculus', 'algebra', 'geometry', 'trigonometry', 'arithmetic', 'statistics', 'stat', 'further math', 'additional math', 'pure math', 'applied math', 'number theory']],
  ['Atom', ['physics', 'mechanics', 'quantum', 'thermodynamics', 'electro', 'nuclear', 'astro', 'optics', 'relativity', 'dynamics', 'kinematics', 'magnetism']],
  ['FlaskConical', ['chemistry', 'chem', 'organic chem', 'inorganic', 'biochem', 'pharmacology', 'lab']],
  ['Microscope', ['microbiology', 'forensic', 'pathology', 'histology', 'cell biology', 'molecular biology']],
  ['Dna', ['genetics', 'genomics', 'dna', 'heredity']],
  ['Leaf', ['biology', 'bio', 'botany', 'zoology', 'ecology', 'anatomy', 'physiology', 'marine', 'environmental', 'agriculture', 'evolution', 'biodiversity']],
  ['Brain', ['psychology', 'neuroscience', 'cognitive', 'mental health', 'counselling', 'counseling', 'behavioural', 'behavioral']],
  ['Languages', ['english', 'language', 'reading', 'writing', 'grammar', 'esl', 'french', 'spanish', 'german', 'arabic', 'chinese', 'japanese', 'korean', 'hindi', 'urdu', 'tamil', 'sinhala', 'malay', 'latin', 'linguistics', 'portuguese', 'italian', 'russian', 'dutch', 'thai', 'vietnamese', 'turkish', 'swahili', 'bengali', 'nepali', 'mandarin', 'cantonese']],
  ['Pen', ['literature', 'creative writing', 'poetry', 'drama', 'theatre', 'essay', 'journalism', 'communication']],
  ['Landmark', ['history', 'ancient', 'medieval', 'modern history', 'world war', 'civilization', 'archaeology', 'political', 'politics', 'government', 'sociology', 'social studies', 'divinity', 'religious', 'religion', 'islamic', 'theology', 'civics', 'international relations', 'law', 'legal studies', 'jurisprudence', 'criminal justice', 'constitutional', 'legal']],
  ['Globe', ['geography', 'geo', 'earth science', 'climate', 'cartography', 'travel', 'tourism', 'global perspectives', 'world affairs', 'geology']],
  ['Code', ['computer', 'computing', 'programming', 'coding', 'software', 'ict', 'information tech', 'data science', 'cyber', 'web', 'digital', 'ai ', 'artificial intelligence', 'machine learning', 'robotics']],
  ['TrendingUp', ['economics', 'econ', 'business', 'accounting', 'finance', 'commerce', 'marketing', 'management', 'entrepreneurship', 'trade', 'banking']],
  ['Music', ['music', 'choir', 'orchestra', 'band', 'singing', 'instrumental', 'composition']],
  ['Palette', ['art', 'design', 'visual art', 'graphic', 'painting', 'drawing', 'sculpture', 'illustration', 'fashion', 'textile', 'ceramics', 'photography', 'photo', 'film', 'media']],
  ['GraduationCap', ['general', 'study', 'revision', 'exam', 'test', 'tutorial', 'engineering', 'physical education', 'pe', 'sports', 'philosophy', 'ethics']],
];

/** Auto-detect the best icon_name for a subject locally. Returns DEFAULT_ICON_NAME if no match. */
export function detectIconName(subjectName: string): string {
  const lower = subjectName.toLowerCase().trim();
  if (!lower) return DEFAULT_ICON_NAME;
  for (const [iconName, keywords] of ICON_KEYWORDS) {
    if (keywords.some((kw) => lower.includes(kw))) return iconName;
  }
  return DEFAULT_ICON_NAME;
}

/** Resolve an icon_name string to a Phosphor Icon component */
export function resolveIcon(iconName: string): Icon {
  return ICON_MAP[iconName] ?? DEFAULT_ICON;
}
