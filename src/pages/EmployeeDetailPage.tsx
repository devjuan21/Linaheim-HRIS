import { useNavigate, useParams } from 'react-router-dom'
import { EmployeeDetailContent } from '../components/common/EmployeeDetailContent'
import { Empty } from '../components/ui/Empty'
import { Icon } from '../components/ui/Icon'
import { card, danger, secondary } from '../components/ui/styles'
import type { Row } from '../types/hris'

export function EmployeeDetailPage({
  employees,
  canEdit,
  onEdit,
  onArchive,
}: {
  employees: Row[]
  canEdit: boolean
  onEdit: (row: Row) => void
  onArchive: (row: Row) => void
}) {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const employee = employees.find((e) => e.id === id)

  if (!employee) {
    return (
      <section className={`${card} p-6`}>
        <Empty label="Employee not found" />
        <div className="mt-4 flex justify-center">
          <button type="button" className={secondary} onClick={() => navigate('/employees')}>
            <Icon name="left" size={16} /> Back to Employees
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className={`${card} p-5`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={secondary} onClick={() => navigate('/employees')}>
          <Icon name="left" size={16} /> Back to Employees
        </button>
        <div className="flex flex-wrap gap-2">
          {canEdit && employee.status !== 'Archived' && (
            <>
              <button type="button" className={secondary} onClick={() => onEdit(employee)}>
                Edit details
              </button>
              <button type="button" className={danger} onClick={() => onArchive(employee)}>
                Archive
              </button>
            </>
          )}
        </div>
      </div>
      <EmployeeDetailContent row={employee} />
    </section>
  )
}
