import type { Field, ModuleSchema, Role, Row } from '../types/hris'

export const leaveTypes = [
  'Vacation Leave',
  'Sick Leave',
  'Emergency Leave',
  'Maternity Leave',
  'Paternity Leave',
  'Other Leave',
]

export const names = [
  'Andrea Santos',
  'Miguel Reyes',
  'Sofia Cruz',
  'Gabriel Mendoza',
  'Isabella Garcia',
  'Lucas Bautista',
  'Mia Ramos',
  'Daniel Aquino',
  'Elena Torres',
  'Paolo Flores',
  'Nina Rivera',
  'Marco Navarro',
]

export const departmentNames = [
  'Operations',
  'Technology',
  'Sales & Marketing',
  'Finance',
  'Human Resources',
  'Administration',
]

const sizes = [72, 56, 44, 32, 26, 18]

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

export const net = (r: Row) => +r.salary + +r.allowances + +r.overtime - +r.deductions

const titles = [
  'Operations Associate',
  'Software Engineer',
  'Marketing Specialist',
  'Finance Analyst',
  'HR Associate',
  'Office Coordinator',
]

const depts = departmentNames.flatMap((name, i) => Array<string>(sizes[i]).fill(name))

/**
 * Demonstration-only employee dataset.
 * All names, emails, phone numbers, and employment details are fictional.
 */
export const employees: Row[] = depts.map((department, i) => {
  const firstNames = [
    'Alex', 'Bea', 'Carlo', 'Diana', 'Eli', 'Faye', 'Gio', 'Hana',
    'Iris', 'Joel', 'Kaye', 'Luis', 'Mara', 'Noel', 'Owen', 'Pia', 'Rico',
  ]
  const lastNames = [
    'Abad', 'Castillo', 'Dizon', 'Lim', 'Medina', 'Ocampo', 'Perez', 'Salazar',
    'Tan', 'Uy', 'Villanueva', 'Yap', 'Zamora', 'Valdez', 'Aguilar',
  ]
  const name = names[i] || `${firstNames[i % 17]} ${lastNames[Math.floor(i / 17)]}`
  return {
    id: `EMP-${String(i + 1).padStart(3, '0')}`,
    name,
    department,
    position: titles[departmentNames.indexOf(department)],
    status: i % 13 === 12 ? 'Probationary' : 'Active',
    email: `${name.toLowerCase().replaceAll(' ', '.')}@example.com`,
    phone: `+63 900 000 ${String(i + 1).padStart(4, '0')}`,
    hired: shifted(-32 - i * 3),
    emergency: 'Not provided',
    address: 'Metro Manila, Philippines',
    document: '',
    notes: 'Joined the team',
  }
})

export const demo: Record<string, Row[]> = {
  Employees: employees,
  Departments: departmentNames.map((name, i) => ({
    id: `DEP-${i + 1}`,
    name,
    head: employees[sizes.slice(0, i).reduce((a, b) => a + b, 0)].name,
    description: `Coordinates ${name.toLowerCase()} and supports day-to-day team operations.`,
    status: 'Active',
  })),
  Positions: titles.map((name, i) => ({
    id: `POS-${i + 1}`,
    name,
    department: departmentNames[i],
    description: `Supports daily activities and team goals in ${departmentNames[i]}.`,
    status: 'Active',
  })),
  'Leave Management': Array.from({ length: 8 }, (_, i) => ({
    id: `LV-${i + 1}`,
    employee: employees[i + 5].id,
    type: leaveTypes[i % 6],
    start: shifted(i + 1),
    end: shifted(i + 2),
    reason: ['Personal plans', 'Medical appointment', 'Family commitment'][i % 3],
    status: i < 5 ? 'Pending' : 'Approved',
  })),
  Payroll: employees.map((e, i) => ({
    id: `PAY-${i + 1}`,
    employee: e.id,
    period,
    salary: String(27500 + (i % 8) * 2500),
    allowances: '2500',
    overtime: i % 5 ? '0' : '650',
    deductions: '1800',
    status: i % 4 && i !== 3 ? 'Draft' : 'Processed',
  })),
  Recruitment: [
    {
      id: 'APP-1',
      name: 'Sam Villanueva',
      vacancy: 'Marketing Specialist',
      email: 'sam@example.com',
      resume: '',
      interview: shifted(3),
      status: 'Interview',
    },
    {
      id: 'APP-2',
      name: 'Jules Medina',
      vacancy: 'Software Engineer',
      email: 'jules@example.com',
      resume: '',
      interview: '',
      status: 'Screening',
    },
    {
      id: 'APP-3',
      name: 'Ari Tan',
      vacancy: 'Operations Associate',
      email: 'ari@example.com',
      resume: '',
      interview: '',
      status: 'Applied',
    },
  ],
  Performance: employees.slice(0, 9).map((e, i) => ({
    id: `REV-${i + 1}`,
    employee: e.id,
    period,
    rating: String(i % 2 ? 4 : 5),
    remarks: 'Meets team goals and communicates progress clearly.',
    status: 'Completed',
  })),
  'User Management': (
    ['Super Admin', 'HR Administrator', 'HR Manager', 'Department Manager', 'Employee'] as Role[]
  ).map((role, i) => ({
    id: `USR-${i + 1}`,
    name: i === 0 ? 'Maria Santos' : employees[i - 1].name,
    email: i === 0 ? 'maria@example.com' : employees[i - 1].email,
    role,
    status: 'Active',
  })),
}

export const navGroups = [
  ['WORKSPACE', 'Dashboard', 'Employees', 'Departments', 'Positions', 'Attendance', 'Leave Management', 'Payroll'],
  ['TALENT', 'Recruitment', 'Performance', 'Reports'],
  ['ADMINISTRATION', 'User Management', 'Settings'],
]

export const moduleRoutes: Record<string, string> = {
  Dashboard: '/dashboard',
  Employees: '/employees',
  Departments: '/departments',
  Positions: '/positions',
  Attendance: '/attendance',
  'Leave Management': '/leave-management',
  Payroll: '/payroll',
  Recruitment: '/recruitment',
  Performance: '/performance',
  Reports: '/reports',
  'User Management': '/user-management',
  Settings: '/settings',
}

export const routeToModule: Record<string, string> = Object.fromEntries(
  Object.entries(moduleRoutes).map(([mod, route]) => [route, mod]),
)

export const rolePages: Record<Role, string[]> = {
  'Super Admin': navGroups.flatMap((g) => g.slice(1)),
  'HR Administrator': [
    'Dashboard', 'Employees', 'Departments', 'Positions', 'Attendance',
    'Leave Management', 'Payroll', 'Recruitment', 'Performance', 'Reports', 'Settings',
  ],
  'HR Manager': [
    'Dashboard', 'Employees', 'Departments', 'Positions', 'Attendance',
    'Leave Management', 'Payroll', 'Recruitment', 'Performance', 'Reports', 'Settings',
  ],
  'Department Manager': [
    'Dashboard', 'Employees', 'Departments', 'Positions', 'Attendance',
    'Leave Management', 'Performance', 'Reports', 'Settings',
  ],
  Employee: ['Dashboard', 'Employees', 'Attendance', 'Leave Management', 'Payroll', 'Settings'],
}

export function attendance(records: Row[], date: string, leaves: Row[] = []): Row[] {
  const age = Math.round((Date.parse(today) - Date.parse(date)) / 86400000)
  if (!Number.isFinite(age) || age < 0) return []
  const misses = [8, 13, 18, 10, 23, 16, 12]
  return records.map((e) => {
    const seed = /^\d+$/.test(e.id.slice(4))
      ? +e.id.slice(4) - 1
      : [...e.id].reduce((n, c) => n + c.charCodeAt(0), 0)
    const rank = (seed * 37 + age * 11) % 248
    const approved = leaves.some(
      (l) => l.employee === e.id && l.status === 'Approved' && l.start <= date && l.end >= date,
    )
    const status = approved
      ? 'On leave'
      : rank < misses[age % 7]
        ? 'Absent'
        : rank < misses[age % 7] + 16
          ? 'On leave'
          : rank % 17 === 0
            ? 'Late'
            : 'Present'
    const working = status === 'Present' || status === 'Late'
    return {
      id: `${e.id}-${date}`,
      employee: e.id,
      date,
      clockIn: working ? (status === 'Late' ? '09:16' : '08:57') : '—',
      clockOut: working ? '18:00' : '—',
      hours: working ? (status === 'Late' ? '7h 44m' : '8h 03m') : '—',
      overtime: working && rank % 11 === 0 ? '1h' : '—',
      status,
    }
  })
}

export const schemas: Record<string, ModuleSchema> = {
  Employees: {
    singular: 'employee',
    description: 'Find and manage employee profiles and employment records.',
    fields: [
      ['name', 'Full name'],
      ['department', 'Department', 'departments'],
      ['position', 'Position', 'positions'],
      ['status', 'Employment status', ['Active', 'Probationary', 'Inactive']],
      ['email', 'Work email', 'email'],
      ['phone', 'Phone number', 'tel'],
      ['hired', 'Date hired', 'date'],
      ['photo', 'Profile photo URL', 'url', true],
      ['address', 'Address', 'text', true],
      ['emergency', 'Emergency contact', 'text', true],
      ['document', 'Document URL', 'url', true],
      ['notes', 'Employment notes', 'textarea', true],
    ],
    columns: ['name', 'department', 'position', 'email', 'hired', 'status'],
  },
  Departments: {
    singular: 'department',
    description: 'Organize teams, department leads, and responsibilities.',
    fields: [
      ['name', 'Department name'],
      ['head', 'Department head'],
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
      ['resume', 'Resume URL', 'url', true],
      ['interview', 'Interview date', 'date', true],
      ['status', 'Application status', ['Applied', 'Screening', 'Interview', 'Accepted', 'Rejected']],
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
  'User Management': {
    singular: 'account',
    description: 'Manage demo accounts, assigned roles, and access permissions.',
    fields: [
      ['name', 'Full name'],
      ['email', 'Email address', 'email'],
      ['role', 'Assigned role', ['Super Admin', 'HR Administrator', 'HR Manager', 'Department Manager', 'Employee']],
      ['status', 'Account status', ['Active', 'Inactive']],
    ],
    columns: ['name', 'email', 'role', 'status'],
  },
}

export const attendanceSchema: { singular: string; description: string; fields: Field[]; columns: string[] } = {
  singular: 'attendance record',
  description: 'Monitor daily clock-ins, working hours, and attendance exceptions.',
  fields: [],
  columns: ['employee', 'date', 'clockIn', 'clockOut', 'hours', 'overtime', 'status'],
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
}

export const calendarEvents: [string, string, string][] = [
  ['New hire orientation', 'People Operations · 9:00 AM', shifted(2)],
  ['Payroll cutoff', 'Finance · End of day', shifted(5)],
  ['Team town hall', 'Company-wide · 2:00 PM', shifted(9)],
]
