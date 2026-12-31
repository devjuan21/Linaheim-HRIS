import {
  ArrowDownUp,
  ArrowRight,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  HelpCircle,
  Inbox,
  LayoutGrid,
  LogOut,
  Menu,
  Minus,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  BarChart3,
  Wallet,
  X,
} from 'lucide-react'

const iconMap = {
  logo: Building2,
  grid: LayoutGrid,
  users: Users,
  building: Building2,
  briefcase: Briefcase,
  clock: Clock,
  calendar: Calendar,
  wallet: Wallet,
  recruit: UserPlus,
  trend: TrendingUp,
  chart: BarChart3,
  shield: ShieldCheck,
  settings: Settings,
  panel: PanelLeft,
  menu: Menu,
  search: Search,
  bell: Bell,
  help: HelpCircle,
  down: ChevronDown,
  right: ChevronRight,
  left: ChevronLeft,
  arrow: ArrowRight,
  plus: Plus,
  check: Check,
  close: X,
  minus: Minus,
  logout: LogOut,
  dots: MoreHorizontal,
  download: Download,
  inbox: Inbox,
  spark: Sparkles,
  sort: ArrowDownUp,
  training: GraduationCap,
  control: SlidersHorizontal,
  restore: RotateCcw,
  document: FileText,
  eye: Eye,
  eyeOff: EyeOff,
  edit: Pencil,
  trash: Trash2,
  sun: Sun,
  moon: Moon,
  onboarding: ClipboardCheck,
} as const

export type IconName = keyof typeof iconMap

export const navIcons: Record<string, IconName> = {
  'Control Center': 'control',
  Dashboard: 'grid',
  Employees: 'users',
  Onboarding: 'onboarding',
  Departments: 'building',
  Positions: 'briefcase',
  Attendance: 'clock',
  'Leave Management': 'calendar',
  Payroll: 'wallet',
  Recruitment: 'recruit',
  Performance: 'trend',
  Training: 'training',
  Reports: 'chart',
  'User Management': 'shield',
  Settings: 'settings',
}

export function Icon({
  name,
  size = 18,
  className = '',
}: {
  name: IconName | string
  size?: number
  className?: string
}) {
  const Component = iconMap[name as IconName] ?? LayoutGrid
  return (
    <Component
      aria-hidden="true"
      size={size}
      strokeWidth={1.75}
      className={`shrink-0 ${className}`}
    />
  )
}
