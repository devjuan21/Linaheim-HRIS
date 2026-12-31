export const roles = [
  'Super Admin',
  'Group HR Director',
  'Affiliate HR Admin',
  'HR Admin',
  'HR Staff',
  'Payroll Officer',
  'Payroll Admin',
  'Department Manager',
  'Supervisor',
  'Employee',
] as const

export type Role = (typeof roles)[number]

export type Row = {
  id: string
  [key: string]: string
}

export type Field = [
  key: string,
  label: string,
  type?: string | string[],
  optional?: boolean,
]

export type ModuleSchema = {
  singular: string
  description: string
  fields: Field[]
  columns: string[]
}

export type ModalState = {
  kind: 'view' | 'form' | 'confirm' | 'delete' | 'events' | 'help' | 'calendar' | 'vacancies'
  module?: string
  row?: Row
  action?: string
}

export type Preferences = {
  name: string
  email: boolean
  weekly: boolean
}

export type SortConfig = {
  key: string
  direction: 'asc' | 'desc'
} | null

export type AuthUserContext = {
  userId: string
  email: string
  fullName: string
  role: Role
  employeeId: string | null
  departmentId: string | null
}
