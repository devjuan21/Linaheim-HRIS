import type { RefObject } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { CompanyRow } from '../../services/superAdminService'
import type { Preferences, Role } from '../../types/hris'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { field, ghost, iconButton } from '../ui/styles'

type GlobalItem = {
  label: string
  hint: string
  go: () => void
}

type HeaderProps = {
  headerRef: RefObject<HTMLElement | null>
  searchRef: RefObject<HTMLInputElement | null>
  page: string
  role: Role
  user: string
  mobile: boolean
  setMobile: (v: boolean) => void
  collapsed: boolean
  setCollapsed: (v: boolean) => void
  popover: string
  setPopover: (v: string) => void
  toggle: (key: string) => void
  global: string
  setGlobal: (v: string) => void
  globalItems: GlobalItem[]
  prefs: Preferences
  readNotices: boolean
  setReadNotices: (v: boolean) => void
  pending: number
  go: (page: string) => void
  openHelp: () => void
  signOut: () => void
  companies: CompanyRow[]
  selectedCompanyId: string
  onSelectCompany: (id: string) => void
}

const panel = 'absolute z-30 rounded-xl border border-line bg-surface p-1.5 shadow-lg'

export function Header({
  headerRef,
  searchRef,
  page,
  role,
  user,
  mobile,
  setMobile,
  collapsed,
  setCollapsed,
  popover,
  setPopover,
  toggle,
  global,
  setGlobal,
  globalItems,
  prefs,
  readNotices,
  setReadNotices,
  pending,
  go,
  openHelp,
  signOut,
  companies,
  selectedCompanyId,
  onSelectCompany,
}: HeaderProps) {
  const { theme, isTransitioning, toggleTheme } = useTheme()

  return (
    <header
      ref={headerRef}
      className="relative z-20 flex h-14 items-center justify-between gap-2 border-b border-line bg-surface px-3 sm:gap-3 sm:px-5"
    >
      <div className="flex min-w-0 shrink items-center gap-2">
        <button
          type="button"
          className={`${iconButton} lg:hidden`}
          aria-label="Open navigation"
          aria-expanded={mobile}
          onClick={() => setMobile(true)}
        >
          <Icon name="menu" />
        </button>
        <button
          type="button"
          className={`${iconButton} hidden lg:inline-grid`}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          <Icon name="panel" />
        </button>
        <span className="hidden h-5 w-px bg-line sm:inline" />
        <button
          type="button"
          onClick={() => go('Dashboard')}
          className="hidden rounded px-1 py-0.5 text-muted transition-colors hover:bg-canvas hover:text-brand-action md:inline"
        >
          Workspace
        </button>
        <Icon name="right" size={13} className="hidden text-muted md:block" />
        {page === 'Employee Details' ? (
          <>
            <button
              type="button"
              onClick={() => go('Employees')}
              className="hidden rounded px-1 py-0.5 text-muted transition-colors hover:bg-canvas hover:text-brand-action sm:inline"
            >
              Employees
            </button>
            <Icon name="right" size={13} className="hidden text-muted sm:block" />
            <span className="hidden min-w-0 truncate font-semibold sm:block">Profile</span>
          </>
        ) : page === 'Onboarding Details' ? (
          <>
            <button
              type="button"
              onClick={() => go('Onboarding')}
              className="hidden rounded px-1 py-0.5 text-muted transition-colors hover:bg-canvas hover:text-brand-action sm:inline"
            >
              Onboarding
            </button>
            <Icon name="right" size={13} className="hidden text-muted sm:block" />
            <span className="hidden min-w-0 truncate font-semibold sm:block">Details</span>
          </>
        ) : (
          <span className="hidden min-w-0 truncate font-semibold sm:block">{page}</span>
        )}
        <span className="font-bold tracking-tight sm:hidden">HRIS-Linaheim</span>
      </div>

      <div className="flex min-w-0 items-center gap-0.5 sm:gap-1.5">
        {companies.length > 0 && (
          <select
            aria-label="Affiliate company scope"
            value={selectedCompanyId}
            onChange={(e) => onSelectCompany(e.target.value)}
            className="hidden h-9 max-w-[190px] rounded-lg border border-line bg-canvas px-2.5 text-xs font-semibold text-ink xl:block"
          >
            <option value="">All OneLGC Affiliates</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <div className="relative">
          <div className="hidden h-9 w-[min(24vw,250px)] items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 md:flex">
            <Icon name="search" size={16} className="text-muted" />
            <input
              ref={searchRef}
              type="search"
              aria-label="Global search"
              value={global}
              placeholder="Search anything..."
              className="min-w-0 flex-1 bg-transparent outline-none"
              onFocus={() => setPopover('search')}
              onChange={(e) => {
                setGlobal(e.target.value)
                setPopover('search')
              }}
            />
          </div>
          <button
            type="button"
            className={`${iconButton} md:hidden`}
            aria-label="Open search"
            aria-expanded={popover === 'search'}
            onClick={() => toggle('search')}
          >
            <Icon name="search" />
          </button>
          {popover === 'search' && (
            <div className={`${panel} right-[-66px] top-full mt-2 w-[min(80vw,320px)] md:right-0`}>
              <input
                autoFocus
                value={global}
                onChange={(e) => setGlobal(e.target.value)}
                aria-label="Search pages and employees"
                placeholder="Search pages and employees"
                className={`${field} md:hidden`}
              />
              {globalItems.length ? (
                globalItems.map((item) => (
                  <button
                    type="button"
                    key={item.label + item.hint}
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 text-left hover:bg-canvas"
                    onClick={item.go}
                  >
                    <strong>{item.label}</strong>
                    <span className="text-muted">{item.hint}</span>
                  </button>
                ))
              ) : (
                <p className="px-3 py-3 text-muted">
                  {global ? 'No matching pages or employees.' : 'Search for a page or employee.'}
                </p>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          className={iconButton}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-busy={isTransitioning}
          onClick={(e) => toggleTheme(e.currentTarget)}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
        </button>

        <div className="relative">
          <button
            type="button"
            className={iconButton}
            aria-label="Notifications"
            aria-expanded={popover === 'notifications'}
            onClick={() => toggle('notifications')}
          >
            <Icon name="bell" />
            {prefs.email && !readNotices && pending > 0 && (
              <span className="absolute right-2.5 top-2.5 size-2 rounded-full border border-white bg-brand" />
            )}
          </button>
          {popover === 'notifications' && (
            <div className={`${panel} -right-12 top-full mt-2 w-[min(82vw,310px)]`}>
              <div className="flex items-center justify-between gap-2 border-b border-line px-2">
                <strong>Notifications</strong>
                <button type="button" className={ghost} onClick={() => setReadNotices(true)}>
                  Mark as read
                </button>
              </div>
              {pending > 0 ? (
                <button
                  type="button"
                  className="flex min-h-16 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-canvas"
                  onClick={() => {
                    setReadNotices(true)
                    go('Leave Management')
                  }}
                >
                  <Icon name="calendar" className="text-brand" />
                  <span>
                    <b>
                      {pending} pending leave {pending === 1 ? 'request' : 'requests'}
                    </b>
                    <span className="block text-muted">Open Leave Management</span>
                  </span>
                </button>
              ) : (
                <p className="p-3 text-muted">You&apos;re all caught up.</p>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          className={`${iconButton} hidden sm:inline-grid`}
          aria-label="Help"
          onClick={() => {
            setPopover('')
            openHelp()
          }}
        >
          <Icon name="help" />
        </button>

        <span className="mx-1 hidden h-6 w-px bg-line sm:block" />

        <div className="relative">
          <button
            type="button"
            aria-label="User profile"
            aria-expanded={popover === 'profile'}
            className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-1 hover:bg-canvas"
            onClick={() => toggle('profile')}
          >
            <Avatar name={user} small />
            <Icon name="down" size={14} className="hidden text-muted sm:block" />
          </button>
          {popover === 'profile' && (
            <div className={`${panel} right-0 top-full mt-2 w-60`}>
              <div className="border-b border-line px-3 py-2">
                <strong>{user}</strong>
                <p className="text-muted">{role}</p>
              </div>
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-canvas"
                onClick={() => go('Settings')}
              >
                <Icon name="settings" size={16} /> Settings
              </button>
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-canvas"
                onClick={signOut}
              >
                <Icon name="logout" size={16} /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
