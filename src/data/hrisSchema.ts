import type { Field, ModuleSchema, Role, Row } from '../types/hris'

export const leaveTypes = [
  'Vacation Leave',
  'Sick Leave',
  'Emergency Leave',
  'Maternity Leave',
  'Paternity Leave',
  'Other Leave',
]

const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function shifted(days = 0) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return iso(d)
}

export const today = shifted()
export const period = today.slice(0, 7)

export const dateLabel = (
  value: string,
  opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' },
) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`).toLocaleDateString('en-US', opts)
    : value || '—'

export const money = (value: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 2,
  }).format(value)

export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')

export const daysBetween = (start: string, end: string) =>
  Math.floor((Date.parse(end) - Date.parse(start)) / 86400000) + 1

export const net = (r: Row) =>
  Number(r.salary || 0) +
  Number(r.allowances || 0) +
  Number(r.overtime || 0) -
  Number(r.deductions || 0)

export const emptyWorkspaceData: Record<string, Row[]> = {
  Employees: [],
  Departments: [],
  Positions: [],
  Attendance: [],
  'Leave Management': [],
  Payroll: [],
  Recruitment: [],
  Performance: [],
  Training: [],
  'User Management': [],
}

export const navGroups = [
  ['WORKSPACE', 'Dashboard', 'Employees', 'Onboarding', 'Departments', 'Positions', 'Attendance', 'Leave Management', 'Payroll'],
  ['TALENT', 'Recruitment', 'Performance', 'Training', 'Reports'],
  ['ADMINISTRATION', 'Control Center', 'User Management', 'Settings'],
]

export const moduleRoutes: Record<string, string> = {
  'Control Center': '/control-center',
  Dashboard: '/dashboard',
  Employees: '/employees',
  Onboarding: '/onboarding',
  Departments: '/departments',
  Positions: '/positions',
  Attendance: '/attendance',
  'Leave Management': '/leave-management',
  Payroll: '/payroll',
  Recruitment: '/recruitment',
  Performance: '/performance',
  Training: '/training',
  Reports: '/reports',
  'User Management': '/user-management',
  Settings: '/settings',
}

export const routeToModule: Record<string, string> = Object.fromEntries(
  Object.entries(moduleRoutes).map(([mod, route]) => [route, mod]),
)

export const rolePages: Record<Role, string[]> = {
  'Super Admin': navGroups.flatMap((g) => g.slice(1)),
  'Group HR Director': [
    'Dashboard', 'Employees', 'Onboarding', 'Departments', 'Positions', 'Attendance',
    'Leave Management', 'Recruitment', 'Performance', 'Training', 'Reports', 'Settings',
  ],
  'Affiliate HR Admin': [
    'Dashboard', 'Employees', 'Onboarding', 'Departments', 'Positions', 'Attendance',
    'Leave Management', 'Recruitment', 'Performance', 'Training', 'Reports', 'Settings',
  ],
  'HR Admin': [
    'Dashboard', 'Employees', 'Onboarding', 'Departments', 'Positions', 'Attendance',
    'Leave Management', 'Recruitment', 'Performance', 'Training', 'Reports', 'Settings',
  ],
  'HR Staff': [
    'Dashboard', 'Employees', 'Onboarding', 'Departments', 'Positions', 'Attendance',
    'Leave Management', 'Recruitment', 'Training', 'Settings',
  ],
  'Payroll Officer': [
    'Dashboard', 'Employees', 'Attendance', 'Payroll', 'Reports', 'Settings',
  ],
  'Payroll Admin': [
    'Dashboard', 'Employees', 'Attendance', 'Payroll', 'Reports', 'Settings',
  ],
  'Department Manager': [
    'Dashboard', 'Employees', 'Onboarding', 'Departments', 'Positions', 'Attendance',
    'Leave Management', 'Performance', 'Training', 'Reports', 'Settings',
  ],
  Supervisor: [
    'Dashboard', 'Employees', 'Onboarding', 'Attendance', 'Leave Management', 'Performance', 'Training', 'Settings',
  ],
  Employee: ['Dashboard', 'Employees', 'Onboarding', 'Attendance', 'Leave Management', 'Payroll', 'Training', 'Settings'],
}

export const schemas: Record<string, ModuleSchema> = {
  Employees: {
    singular: 'employee',
    description: 'Find and manage employee profiles and employment records.',
    fields: [
      ['name', 'Full name'],
      ['department', 'Department', 'departments'],
      ['position', 'Position', 'positions'],
      ['status', 'Employment status', ['Active', 'Probationary', 'On Leave', 'Inactive']],
      ['email', 'Work email', 'email'],
      ['phone', 'Phone number', 'tel'],
      ['hired', 'Date hired', 'date'],
      ['notes', 'Employment notes', 'textarea', true],
    ],
    columns: ['name', 'department', 'position', 'email', 'hired', 'status'],
  },
  Departments: {
    singular: 'department',
    description: 'Organize teams, department leads, and responsibilities.',
    fields: [
      ['name', 'Department name'],
      ['description', 'Description', 'textarea'],
    ],
    columns: ['name', 'head', 'description', 'count', 'status'],
  },
  Positions: {
    singular: 'position',
    description: 'Manage job titles and their department assignments.',
    fields: [
      ['name', 'Position title'],
      ['department', 'Department', 'departments'],
      ['description', 'Job description', 'textarea'],
    ],
    columns: ['name', 'department', 'description', 'status'],
  },
  'Leave Management': {
    singular: 'leave request',
    description: 'Review requests and keep track of employee leave balances.',
    fields: [
      ['employee', 'Employee', 'employees'],
      ['type', 'Leave type', leaveTypes],
      ['start', 'Start date', 'date'],
      ['end', 'End date', 'date'],
      ['reason', 'Reason', 'textarea'],
    ],
    columns: ['employee', 'type', 'start', 'end', 'days', 'status'],
  },
  Payroll: {
    singular: 'payroll record',
    description: 'Review compensation, calculate net pay, and generate payslips.',
    fields: [
      ['employee', 'Employee', 'employees'],
      ['period', 'Payroll period', 'month'],
      ['salary', 'Basic salary', 'number'],
      ['allowances', 'Allowances', 'number'],
      ['overtime', 'Overtime pay', 'number'],
      ['deductions', 'Deductions', 'number'],
      ['status', 'Payroll status', ['Draft', 'Processed']],
    ],
    columns: ['employee', 'period', 'salary', 'allowances', 'overtime', 'deductions', 'net', 'status'],
  },
  Recruitment: {
    singular: 'applicant',
    description: 'Track open vacancies, applicants, and upcoming interviews.',
    fields: [
      ['name', 'Applicant name'],
      ['vacancy', 'Job vacancy', 'positions'],
      ['email', 'Email address', 'email'],
      ['interview', 'Interview date', 'date', true],
      ['status', 'Application status', ['Applied', 'Screening', 'Interview', 'Offer', 'Accepted', 'Rejected']],
    ],
    columns: ['name', 'vacancy', 'email', 'interview', 'status'],
  },
  Performance: {
    singular: 'evaluation',
    description: 'Record ratings, feedback, and evaluation history.',
    fields: [
      ['employee', 'Employee', 'employees'],
      ['period', 'Evaluation period', 'month'],
      ['rating', 'Rating (1–5)', ['1', '2', '3', '4', '5']],
      ['remarks', 'Evaluation remarks', 'textarea'],
      ['status', 'Status', ['Completed', 'Draft']],
    ],
    columns: ['employee', 'period', 'rating', 'remarks', 'status'],
  },
  Training: {
    singular: 'training program',
    description: 'Manage training programs, schedules, and employee development.',
    fields: [
      ['name', 'Program title'],
      ['provider', 'Training provider', 'text', true],
      ['start', 'Start date', 'date', true],
      ['end', 'End date', 'date', true],
      ['description', 'Description', 'textarea', true],
      ['status', 'Status', ['Active', 'Inactive', 'Archived']],
    ],
    columns: ['name', 'provider', 'start', 'end', 'status'],
  },
  'User Management': {
    singular: 'account',
    description: 'Manage user accounts, assigned roles, and access permissions.',
    fields: [
      ['name', 'Full name'],
      ['email', 'Email address', 'email'],
      ['role', 'Assigned role', ['Super Admin', 'HR Admin', 'HR Staff', 'Payroll Admin', 'Department Manager', 'Employee']],
      ['status', 'Account status', ['Active', 'Inactive']],
    ],
    columns: ['name', 'email', 'role', 'status'],
  },
}

export const attendanceSchema: { singular: string; description: string; fields: Field[]; columns: string[] } = {
  singular: 'attendance record',
  description: 'Monitor daily clock-ins, working hours, and attendance exceptions.',
  fields: [
    ['employee', 'Employee', 'employees'],
    ['date', 'Attendance date', 'date'],
    ['clockIn', 'Clock-in time (HH:MM)', 'time', true],
    ['clockOut', 'Clock-out time (HH:MM)', 'time', true],
    ['status', 'Attendance status', ['Present', 'Late', 'Absent', 'Half-day', 'On leave', 'Rest day', 'Holiday']],
    ['remarks', 'Remarks', 'textarea', true],
  ],
  columns: ['employee', 'date', 'clockIn', 'clockOut', 'hours', 'overtime', 'status'],
}

export const moduleTableMap: Record<string, string> = {
  Employees: 'employees',
  Departments: 'departments',
  Positions: 'positions',
  Attendance: 'attendance_records',
  'Leave Management': 'leave_requests',
  Payroll: 'payroll_run_employees',
  Recruitment: 'job_applications',
  Performance: 'performance_reviews',
  Training: 'training_programs',
}

export const columnLabels: Record<string, string> = {
  name: 'Name',
  employee: 'Employee',
  department: 'Department',
  position: 'Position',
  email: 'Email address',
  hired: 'Date hired',
  status: 'Status',
  head: 'Department head',
  description: 'Description',
  count: 'Employees',
  type: 'Leave type',
  start: 'Start date',
  end: 'End date',
  days: 'Days',
  period: 'Period',
  salary: 'Basic salary',
  allowances: 'Allowances',
  overtime: 'Overtime',
  deductions: 'Deductions',
  net: 'Net pay',
  vacancy: 'Vacancy',
  interview: 'Interview date',
  rating: 'Rating',
  remarks: 'Remarks',
  role: 'Role',
  date: 'Date',
  clockIn: 'Clock-in',
  clockOut: 'Clock-out',
  hours: 'Working hours',
  provider: 'Provider',
}
