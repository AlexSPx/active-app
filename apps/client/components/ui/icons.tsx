import { useCSSVariable } from 'uniwind'
import {
  Activity as ActivityIcon,
  AlertTriangle as AlertTriangleIcon,
  ArrowDown as ArrowDownIcon,
  ArrowLeft as ArrowLeftIcon,
  ArrowRight as ArrowRightIcon,
  ArrowUp as ArrowUpIcon,
  ArrowUpRight as ArrowUpRightIcon,
  BarChart2 as BarChart2Icon,
  Bell as BellIcon,
  BicepsFlexed as BicepsFlexedIcon,
  Calendar as CalendarIcon,
  CalendarCheck as CalendarCheckIcon,
  CalendarDays as CalendarDaysIcon,
  Camera as CameraIcon,
  Check as CheckIcon,
  CheckCircle2 as CheckCircle2Icon,
  ChevronDown as ChevronDownIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  ChevronUp as ChevronUpIcon,
  CirclePlay as CirclePlayIcon,
  Heart as HeartIcon,
  Clock as ClockIcon,
  Clock3 as Clock3Icon,
  Database as DatabaseIcon,
  Download as DownloadIcon,
  Dumbbell as DumbbellIcon,
  Edit3 as Edit3Icon,
  Flame as FlameIcon,
  Globe2 as Globe2Icon,
  History as HistoryIcon,
  Home as HomeIcon,
  Image as ImageLucideIcon,
  Library as LibraryIcon,
  Lock as LockIcon,
  LogOut as LogOutIcon,
  MessageCircle as MessageCircleIcon,
  Minus as MinusIcon,
  MoreHorizontal as MoreHorizontalIcon,
  Palette as PaletteIcon,
  Pencil as PencilIcon,
  Play as PlayIcon,
  Plus as PlusIcon,
  RefreshCw as RefreshCwIcon,
  Repeat2 as Repeat2Icon,
  Repeat as RepeatIcon,
  Ruler as RulerIcon,
  ScrollText as ScrollTextIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Share as ShareIcon,
  ShieldCheck as ShieldCheckIcon,
  SlidersHorizontal as SlidersHorizontalIcon,
  Star as StarIcon,
  Timer as TimerIcon,
  Trash2 as Trash2Icon,
  Trophy as TrophyIcon,
  UserRound as UserRoundIcon,
  Weight as WeightIcon,
  X as XIcon,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react-native'

type IconProps = LucideProps

function ThemedIcon({ icon: Icon, ...props }: IconProps & { icon: LucideIcon }) {
  const foreground = useCSSVariable('--color-foreground')
  const resolvedColor = typeof foreground === 'string' ? foreground : '#28202E'

  return <Icon {...props} color={resolvedColor} />
}

function cadenceIcon(Icon: LucideIcon) {
  return function CadenceIcon({ color, ...props }: IconProps) {
    if (color != null) return <Icon {...props} color={color} />
    return <ThemedIcon icon={Icon} {...props} />
  }
}

export const Flame = cadenceIcon(FlameIcon)
export const Repeat2 = cadenceIcon(Repeat2Icon)
export const Activity = cadenceIcon(ActivityIcon)
export const AlertTriangle = cadenceIcon(AlertTriangleIcon)
export const ArrowDown = cadenceIcon(ArrowDownIcon)
export const ArrowLeft = cadenceIcon(ArrowLeftIcon)
export const ArrowRight = cadenceIcon(ArrowRightIcon)
export const ArrowUp = cadenceIcon(ArrowUpIcon)
export const ArrowUpRight = cadenceIcon(ArrowUpRightIcon)
export const BarChart2 = cadenceIcon(BarChart2Icon)
export const Bell = cadenceIcon(BellIcon)
export const BicepsFlexed = cadenceIcon(BicepsFlexedIcon)
export const Calendar = cadenceIcon(CalendarIcon)
export const CalendarCheck = cadenceIcon(CalendarCheckIcon)
export const CalendarDays = cadenceIcon(CalendarDaysIcon)
export const Camera = cadenceIcon(CameraIcon)
export const Check = cadenceIcon(CheckIcon)
export const CheckCircle2 = cadenceIcon(CheckCircle2Icon)
export const ChevronDown = cadenceIcon(ChevronDownIcon)
export const ChevronLeft = cadenceIcon(ChevronLeftIcon)
export const ChevronRight = cadenceIcon(ChevronRightIcon)
export const ChevronUp = cadenceIcon(ChevronUpIcon)
export const CirclePlay = cadenceIcon(CirclePlayIcon)
export const Heart = cadenceIcon(HeartIcon)
export const Clock = cadenceIcon(ClockIcon)
export const Clock3 = cadenceIcon(Clock3Icon)
export const Database = cadenceIcon(DatabaseIcon)
export const Download = cadenceIcon(DownloadIcon)
export const Dumbbell = cadenceIcon(DumbbellIcon)
export const Edit3 = cadenceIcon(Edit3Icon)
export const Globe2 = cadenceIcon(Globe2Icon)
export const History = cadenceIcon(HistoryIcon)
export const Home = cadenceIcon(HomeIcon)
export const ImageIcon = cadenceIcon(ImageLucideIcon)
export const Library = cadenceIcon(LibraryIcon)
export const Lock = cadenceIcon(LockIcon)
export const LogOut = cadenceIcon(LogOutIcon)
export const MessageCircle = cadenceIcon(MessageCircleIcon)
export const Minus = cadenceIcon(MinusIcon)
export const MoreHorizontal = cadenceIcon(MoreHorizontalIcon)
export const Palette = cadenceIcon(PaletteIcon)
export const Pencil = cadenceIcon(PencilIcon)
export const Play = cadenceIcon(PlayIcon)
export const Plus = cadenceIcon(PlusIcon)
export const RefreshCw = cadenceIcon(RefreshCwIcon)
export const Repeat = cadenceIcon(RepeatIcon)
export const Ruler = cadenceIcon(RulerIcon)
export const ScrollText = cadenceIcon(ScrollTextIcon)
export const Search = cadenceIcon(SearchIcon)
export const Settings = cadenceIcon(SettingsIcon)
export const Share = cadenceIcon(ShareIcon)
export const ShieldCheck = cadenceIcon(ShieldCheckIcon)
export const SlidersHorizontal = cadenceIcon(SlidersHorizontalIcon)
export const Star = cadenceIcon(StarIcon)
export const Timer = cadenceIcon(TimerIcon)
export const Trash2 = cadenceIcon(Trash2Icon)
export const Trophy = cadenceIcon(TrophyIcon)
export const UserRound = cadenceIcon(UserRoundIcon)
export const Weight = cadenceIcon(WeightIcon)
export const X = cadenceIcon(XIcon)
