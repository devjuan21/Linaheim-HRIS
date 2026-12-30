import { useState } from 'react'
import { Icon } from '../components/ui/Icon'
import { Logo } from '../components/ui/Logo'
import { field, primary } from '../components/ui/styles'
import { roles, type Role, type Row } from '../types/hris'

export function LoginPage({
  accounts,
  enter,
}: {
  accounts: Row[]
  enter: (role: Role) => void
}) {
  const available = roles.filter((r) =>
    accounts.some((a) => a.role === r && a.status === 'Active'),
  )
  const [role, setRole] = useState<Role | undefined>(available[0])

  return (
    <main className="grid min-h-dvh bg-white md:grid-cols-[1fr_1fr]">
      <div className="grid content-center justify-items-center px-5 py-12">
        <div className="w-full max-w-[390px]">
          <Logo />
          <div className="mt-10 inline-flex rounded-full border border-brand-line bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-deep">
            DEMO WORKSPACE
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-[-.04em]">
            Sign in to HRIS-Linaheim
          </h1>
          <p className="mt-2 text-muted">
            Choose a demo role to see its workspace. No credentials needed.
          </p>
          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (role) enter(role)
            }}
          >
            <label className="block space-y-1.5 font-semibold">
              Demo role
              <select
                className={field}
                value={role || ''}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                {available.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <button type="submit" className={`${primary} w-full`} disabled={!role}>
              Enter demo workspace <Icon name="arrow" size={17} />
            </button>
          </form>
        </div>
      </div>

      <div className="relative hidden overflow-hidden bg-brand-deep p-14 text-white md:grid md:content-center">
        <div
          aria-hidden="true"
          className="absolute -right-12 -top-20 size-96 rounded-full border border-brand-light/45 ring-30 ring-brand-light/15 ring-offset-30 ring-offset-brand-deep"
        />
        <div className="relative max-w-md">
          <Icon name="users" size={34} />
          <p className="mt-5 text-3xl font-bold tracking-tight">
            Your people operations, all in one place.
          </p>
          <p className="mt-4 text-brand-on-deep">
            Find employee records, review attendance, and manage requests from one workspace.
          </p>
        </div>
      </div>
    </main>
  )
}
