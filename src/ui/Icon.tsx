// One import per icon: from the package's main file, all 1,900 icons ship and load at startup.
import type { LucideIcon } from 'lucide-react-native';
import Activity from 'lucide-react-native/icons/activity';
import ArrowDown from 'lucide-react-native/icons/arrow-down';
import ArrowDownLeft from 'lucide-react-native/icons/arrow-down-left';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import Clock from 'lucide-react-native/icons/clock';
import Download from 'lucide-react-native/icons/download';
import ArrowLeftRight from 'lucide-react-native/icons/arrow-left-right';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import Banknote from 'lucide-react-native/icons/banknote';
import Bell from 'lucide-react-native/icons/bell';
import BriefcaseBusiness from 'lucide-react-native/icons/briefcase-business';
import Bus from 'lucide-react-native/icons/bus';
import Camera from 'lucide-react-native/icons/camera';
import ChartColumn from 'lucide-react-native/icons/chart-column';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ChevronsUpDown from 'lucide-react-native/icons/chevrons-up-down';
import CircleHelp from 'lucide-react-native/icons/circle-question-mark';
import ClipboardPaste from 'lucide-react-native/icons/clipboard-paste';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import Coffee from 'lucide-react-native/icons/coffee';
import Delete from 'lucide-react-native/icons/delete';
import EllipsisVertical from 'lucide-react-native/icons/ellipsis-vertical';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import Heart from 'lucide-react-native/icons/heart';
import House from 'lucide-react-native/icons/house';
import Landmark from 'lucide-react-native/icons/landmark';
import List from 'lucide-react-native/icons/list';
import Image from 'lucide-react-native/icons/image';
import Lock from 'lucide-react-native/icons/lock';
import LogOut from 'lucide-react-native/icons/log-out';
import Mail from 'lucide-react-native/icons/mail';
import MessageSquareText from 'lucide-react-native/icons/message-square-text';
import Plus from 'lucide-react-native/icons/plus';
import Search from 'lucide-react-native/icons/search';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import ShoppingBasket from 'lucide-react-native/icons/shopping-basket';
import Smartphone from 'lucide-react-native/icons/smartphone';
import Split from 'lucide-react-native/icons/split';
import Tag from 'lucide-react-native/icons/tag';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import UserPlus from 'lucide-react-native/icons/user-plus';
import Users from 'lucide-react-native/icons/users';
import Wallet from 'lucide-react-native/icons/wallet';
import X from 'lucide-react-native/icons/x';
import Calendar from 'lucide-react-native/icons/calendar';
import Coins from 'lucide-react-native/icons/coins';
import FileText from 'lucide-react-native/icons/file-text';
import Globe from 'lucide-react-native/icons/globe';
import Info from 'lucide-react-native/icons/info';
import Moon from 'lucide-react-native/icons/moon';
import Pencil from 'lucide-react-native/icons/pencil';
import Repeat from 'lucide-react-native/icons/repeat';
import Send from 'lucide-react-native/icons/send';
import Trash2 from 'lucide-react-native/icons/trash';
import Clapperboard from 'lucide-react-native/icons/clapperboard';
import Fuel from 'lucide-react-native/icons/fuel';
import Gift from 'lucide-react-native/icons/gift';
import GraduationCap from 'lucide-react-native/icons/graduation-cap';
import HandCoins from 'lucide-react-native/icons/hand-coins';
import Percent from 'lucide-react-native/icons/percent';
import PiggyBank from 'lucide-react-native/icons/piggy-bank';
import Plane from 'lucide-react-native/icons/plane';
import Receipt from 'lucide-react-native/icons/receipt';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import Sparkles from 'lucide-react-native/icons/sparkles';
import Store from 'lucide-react-native/icons/store';
import Zap from 'lucide-react-native/icons/zap';
import Laptop from 'lucide-react-native/icons/laptop';
import Palette from 'lucide-react-native/icons/palette';
import TrendingUp from 'lucide-react-native/icons/trending-up';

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
