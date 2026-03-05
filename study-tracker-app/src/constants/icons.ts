import {
  Calculator,
  BookOpen,
  Atom,
  FlaskConical,
  Leaf,
  Globe,
  Landmark,
  Monitor,
  TrendingUp,
  Pen,
  type LucideIcon,
} from 'lucide-react-native';

const SUBJECT_ICON_MAP: Record<string, LucideIcon> = {
  math: Calculator,
  physics: Atom,
  chemistry: FlaskConical,
  biology: Leaf,
  english: BookOpen,
  history: Landmark,
  geography: Globe,
  computer: Monitor,
  economics: TrendingUp,
  literature: Pen,
};

const DEFAULT_ICON = BookOpen;

export function getIconForSubject(subjectName: string): LucideIcon {
  const lower = subjectName.toLowerCase();
  for (const [key, icon] of Object.entries(SUBJECT_ICON_MAP)) {
    if (lower.includes(key)) return icon;
  }
  return DEFAULT_ICON;
}
