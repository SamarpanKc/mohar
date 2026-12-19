import {
  Activity,
  ArrowDown,
  ArrowDownLeft,
  ArrowRight,
  Clock,
  Download,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Bell,
  BriefcaseBusiness,
  Bus,
  Camera,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  ClipboardPaste,
  CloudOff,
  Coffee,
  Delete,
  EllipsisVertical,
  Eye,
  EyeOff,
  Heart,
  House,
  Landmark,
  List,
  Image,
  Lock,
  LogOut,
  Mail,
  MessageSquareText,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Split,
  Tag,
  TriangleAlert,
  UserPlus,
  Users,
  Wallet,
  X,
  Calendar,
  Coins,
  FileText,
  Globe,
  Info,
  Moon,
  Pencil,
  Repeat,
  Send,
  Trash2,
  Clapperboard,
  Fuel,
  Gift,
  GraduationCap,
  HandCoins,
  Percent,
  PiggyBank,
  Plane,
  Receipt,
  RotateCcw,
  Sparkles,
  Store,
  Zap,
  Laptop,
  Palette,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react-native';

import type { ColorToken } from './theme';
import { useTheme } from './useTheme';

// Only the icons spec §4 names, so the bundle carries just these.
const icons = {
  Activity,
  ArrowDown,
  ArrowDownLeft,
  ArrowRight,
  Clock,
  Download,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Bell,
  BriefcaseBusiness,
  Bus,
  Camera,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  ClipboardPaste,
  CloudOff,
  Coffee,
  Delete,
  EllipsisVertical,
  Eye,
  EyeOff,
  Heart,
  House,
  Landmark,
  List,
  Image,
  Lock,
  LogOut,
  Mail,
  MessageSquareText,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Split,
  Tag,
  TriangleAlert,
  UserPlus,
  Users,
  Wallet,
  X,
  // Category icons (src/db/seed.ts).
  Clapperboard,
  Fuel,
  Gift,
  GraduationCap,
  HandCoins,
  Percent,
  PiggyBank,
  Plane,
  Receipt,
  RotateCcw,
  Sparkles,
  Store,
  Zap,
  Calendar,
  Coins,
  FileText,
  Globe,
  Info,
  Moon,
  Pencil,
  Repeat,
  Send,
  Trash2,
  Laptop,
  Palette,
  TrendingUp,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

export function isIconName(name: string): name is IconName {
  return Object.prototype.hasOwnProperty.call(icons, name);
}

/** A stored icon name (e.g. categories.icon) if it is one we ship, else undefined. */
export function toIconName(name: string | null | undefined): IconName | undefined {
  return name && isIconName(name) ? name : undefined;
}

/** Lucide keeps its visual weight at small sizes only with a heavier stroke (spec §4). */
export function strokeFor(size: number): number {
  if (size <= 16) return 2.2;
  if (size < 20) return 2;
  return 1.8;
}

export type IconProps = {
  name: IconName;
  size?: number;
  color?: ColorToken;
  strokeWidth?: number;
};

export function Icon({ name, size = 24, color = 'ink', strokeWidth }: IconProps) {
  const t = useTheme();
  const Glyph = icons[name];
  return (
    <Glyph
      size={size}
      color={t.colors[color]}
      strokeWidth={strokeWidth ?? strokeFor(size)}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
