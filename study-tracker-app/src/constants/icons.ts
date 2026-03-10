import {
  // Math & Numbers
  Calculator, Hash, Pi, Sigma, Percent, MathOperations, InfinityIcon, Function as FunctionIcon,
  // Science
  Atom, Flask, TestTube, Microscope, Dna,
  // Biology & Nature
  Leaf, Tree, Flower, Bug, Plant, Heart,
  // Medicine & Health
  Stethoscope, HeartStraight, Pill, Syringe, FirstAid, Pulse, Thermometer,
  // Brain & Psychology
  Brain, Lightbulb, Eye, Scan, Sparkle,
  // Languages & Literature
  Translate, BookOpen, BookOpen as BookTextIcon, BookBookmark, Books, Pen, PenNib, Pencil, TextT, Quotes, Scroll, Notebook,
  // History & Civics
  Bank, Buildings, Crown, Shield, Sword, Flag, Scales,
  // Geography & Earth
  Globe, Mountains, MapTrifold, MapPin, Compass, Waves, Sun, Cloud, Wind,
  // Computer Science & Tech
  Monitor, Laptop, Cpu, Code, Terminal, Database, WifiHigh, HardDrive,
  // Engineering & Building
  Wrench, Gear, Hammer, HardHat, Ruler, Equals, Shapes, Package,
  // Economics & Business
  TrendUp, CurrencyDollar, ChartBar, ChartPie, Briefcase, Wallet, Receipt,
  // Art & Design
  Palette, PaintBrush, PenNib as PenToolIcon, Stack, Scissors, Aperture, SquaresFour,
  // Music
  MusicNote, MusicNotes, Headphones, Radio, Microphone, Guitar,
  // Film & Media
  FilmSlate, Camera, Video, Television, FilmStrip, Image,
  // Sports & PE
  Barbell, Medal, Trophy, Timer, Bicycle, PersonSimpleWalk,
  // Philosophy & Ethics
  Diamond, RadioButton, Planet,   // Communication
  Chat, Megaphone, Newspaper, Rss,
  // Misc Academic
  GraduationCap, Seal, ClipboardText, FileText, PresentationChart, Chalkboard, Users,
  type Icon,
} from 'phosphor-react-native';

/** Every icon we support — keyed by the icon_name stored in the DB (100+ icons) */
export const ICON_MAP: Record<string, Icon> = {
  // Math & Numbers
  Calculator, Hash, Pi, Sigma, Percent, Binary: MathOperations, Infinity: InfinityIcon, SquareFunction: FunctionIcon,
  // Science
  Atom, FlaskConical: Flask, FlaskRound: Flask, TestTube, Microscope, Dna, Beaker: Flask,
  // Biology & Nature
  Leaf, TreePine: Tree, Flower2: Flower, Bug, Sprout: Plant, Apple: Leaf, Egg: Leaf,
  // Medicine & Health
  Stethoscope, HeartPulse: HeartStraight, Pill, Syringe, Cross: FirstAid, Activity: HeartStraight, Thermometer,
  // Brain & Psychology
  Brain, Lightbulb, Eye, Scan, Sparkles: Sparkle,
  // Languages & Literature
  Languages: Translate, BookOpen, BookText: BookTextIcon, BookMarked: BookBookmark, Library: Books, Pen, PenTool: PenNib, Pencil, Type: TextT, Quote: Quotes, ScrollText: Scroll, NotebookPen: Notebook,
  // History & Civics
  Landmark: Bank, Castle: Buildings, Crown, Scroll, Shield, Swords: Sword, Flag, Scale: Scales,
  // Geography & Earth
  Globe, Mountain: Mountains, Map: MapTrifold, MapPin, Compass, Waves, Sun, Cloud, Wind,
  // Computer Science & Tech
  Monitor, Laptop, Cpu, Code, Terminal, Database, Wifi: WifiHigh, Server: HardDrive, CircuitBoard: Cpu,
  // Engineering & Building
  Wrench, Cog: Gear, Hammer, HardHat, Ruler, Tangent: Equals, Shapes, Box: Package,
  // Economics & Business
  TrendingUp: TrendUp, DollarSign: CurrencyDollar, BarChart3: ChartBar, PieChart: ChartPie, Briefcase, Building2: Buildings, Wallet, Receipt,
  // Art & Design
  Palette, Brush: PaintBrush, Paintbrush: PaintBrush, Figma: PenNib, Layers: Stack, Scissors, Aperture, Grid3x3: SquaresFour,
  // Music
  Music: MusicNote, Music2: MusicNotes, Headphones, Radio, Mic: Microphone, Guitar,
  // Film & Media
  Clapperboard: FilmSlate, Camera, Video, Tv: Television, Film: FilmStrip, Image,
  // Sports & PE
  Dumbbell: Barbell, Medal, Trophy, Timer, Bike: Bicycle, PersonStanding: PersonSimpleWalk,
  // Philosophy & Ethics
  Heart, CircleDot: RadioButton, Orbit: Planet, Gem: Diamond,
  // Communication
  MessageSquare: Chat, Megaphone, Newspaper, Rss,
  // Misc Academic
  GraduationCap, Award: Medal, BadgeCheck: Seal, ClipboardList: ClipboardText, FileText, Presentation: PresentationChart, School: Chalkboard, Users,
};

/** All valid icon names — exported for the edge function */
export const ICON_NAMES = Object.keys(ICON_MAP);

/** Default/placeholder icon when nothing matches */
export const DEFAULT_ICON: Icon = BookOpen;
export const DEFAULT_ICON_NAME = 'BookOpen';

/** Keyword → icon_name mapping for instant local detection. Order matters — first match wins. */
const ICON_KEYWORDS: [string, string[]][] = [
  ['Calculator', ['math', 'maths', 'mathematics', 'calculus', 'algebra', 'geometry', 'trigonometry', 'arithmetic', 'further math', 'additional math', 'pure math', 'applied math', 'number theory']],
  ['Sigma', ['statistics', 'stat']],
  ['Atom', ['physics', 'mechanics', 'quantum', 'thermodynamics', 'electro', 'nuclear', 'astro', 'optics', 'relativity', 'dynamics', 'kinematics', 'magnetism']],
  ['FlaskConical', ['chemistry', 'chem', 'organic chem', 'inorganic', 'biochem', 'pharmacology', 'lab']],
  ['Microscope', ['microbiology', 'forensic', 'pathology', 'histology', 'cell biology', 'molecular biology']],
  ['Dna', ['genetics', 'genomics', 'dna', 'heredity']],
  ['Leaf', ['biology', 'bio', 'botany', 'zoology', 'ecology', 'anatomy', 'physiology', 'marine', 'environmental', 'agriculture', 'evolution', 'biodiversity']],
  ['Stethoscope', ['medicine', 'medical', 'nursing', 'health science', 'clinical', 'dentistry', 'veterinary', 'public health']],
  ['Brain', ['psychology', 'neuroscience', 'cognitive', 'mental health', 'counselling', 'counseling', 'behavioural', 'behavioral']],
  ['Languages', ['english', 'language', 'reading', 'writing', 'grammar', 'esl', 'french', 'spanish', 'german', 'arabic', 'chinese', 'japanese', 'korean', 'hindi', 'urdu', 'tamil', 'sinhala', 'malay', 'latin', 'linguistics', 'portuguese', 'italian', 'russian', 'dutch', 'thai', 'vietnamese', 'turkish', 'swahili', 'bengali', 'nepali', 'mandarin', 'cantonese']],
  ['Landmark', ['history', 'ancient', 'medieval', 'modern history', 'world war', 'civilization', 'archaeology', 'political', 'politics', 'government', 'sociology', 'social studies', 'divinity', 'religious', 'religion', 'islamic', 'theology', 'civics', 'international relations']],
  ['Scale', ['law', 'legal studies', 'jurisprudence', 'criminal justice', 'constitutional', 'legal']],
  ['Globe', ['geography', 'geo', 'earth science', 'climate', 'cartography', 'travel', 'tourism', 'global perspectives', 'world affairs', 'geology']],
  ['Code', ['computer', 'computing', 'programming', 'coding', 'software', 'ict', 'information tech', 'data science', 'cyber', 'web', 'digital']],
  ['Cpu', ['ai ', 'artificial intelligence', 'machine learning', 'robotics', 'deep learning', 'neural network', 'automation']],
  ['TrendingUp', ['economics', 'econ', 'business', 'accounting', 'finance', 'commerce', 'marketing', 'management', 'entrepreneurship', 'trade', 'banking']],
  ['Pen', ['literature', 'creative writing', 'poetry', 'drama', 'theatre', 'essay', 'journalism', 'communication']],
  ['Music', ['music', 'choir', 'orchestra', 'band', 'singing', 'instrumental', 'composition']],
  ['Palette', ['art', 'design', 'visual art', 'graphic', 'painting', 'drawing', 'sculpture', 'illustration', 'fashion', 'textile', 'ceramics']],
  ['Camera', ['photography', 'photo', 'videography', 'cinematography']],
  ['Clapperboard', ['film', 'media', 'media studies', 'cinema', 'animation', 'broadcast']],
  ['Heart', ['philosophy', 'ethics', 'moral', 'critical thinking', 'theory of knowledge', 'tok']],
  ['Dumbbell', ['physical education', 'pe', 'sports', 'sport science', 'exercise', 'fitness', 'kinesiology', 'athletics']],
  ['Wrench', ['engineering', 'mechanics', 'technical', 'workshop', 'woodwork', 'metalwork', 'construction', 'architecture', 'design tech', 'd&t', 'dt']],
  ['GraduationCap', ['general', 'study', 'revision', 'exam', 'test', 'tutorial']],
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
