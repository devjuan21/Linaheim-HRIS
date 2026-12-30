import { navGroups, rolePages } from '../../data/hrisSchema'
import type { Role } from '../../types/hris'
import { Avatar } from '../ui/Avatar'
import { Icon, navIcons } from '../ui/Icon'
import { Logo } from '../ui/Logo'

type SidebarProps = {
  role: Role
  user: string
  page: string
  collapsed: boolean
  mobile: boolean
  setMobile: (v: boolean) => void
  popover: string
  toggle: (key: string) => void
  go: (page: string) => void
  signOut: () => void
}

const panel = 'absolute z-30 rounded-xl border border-line bg-white p-1.5 shadow-lg'

export function Sidebar({
  role,
  user,
  page,
  collapsed,
  mobile,
  setMobile,
  popover,
  toggle,
  go,
  signOut,
}: SidebarProps) {
  return (
    <>
      {mobile && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-ink/40 lg:hidden"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col border-r border-line bg-white ${
          mobile ? 'flex w-[235px]' : 'hidden lg:flex'
        } ${collapsed ? 'lg:w-[72px]' : 'lg:w-[232px]'}`}
      >
        <div
          className={`flex h-[71px] shrink-0 items-center border-b border-line px-4 ${
            collapsed ? 'lg:justify-center lg:px-0' : ''
          }`}
        >
          <button
            type="button"
            aria-label="HRIS-Linaheim dashboard"
            className="flex min-h-11 items-center text-left"
            onClick={() => go('Dashboard')}
          >
            <span className={collapsed ? 'lg:hidden' : ''}>
              <Logo />
            </span>
            {collapsed && (
              <span className="hidden lg:block">
                <Logo compact />
              </span>
            )}
          </button>
        </div>

        <nav
          aria-label="Main navigation"
          className={`flex-1 overflow-y-auto px-3 py-3 ${collapsed ? 'lg:px-2.5' : ''}`}
        >
          {navGroups.map(([label, ...items]) => {
            const available = items.filter((item) => rolePages[role].includes(item))
            if (!available.length) return null
            return (
              <div key={label} className="mb-3.5">
                <div
                  className={`px-2.5 pb-1.5 pt-1 text-xs font-bold tracking-[.08em] text-muted ${
                    collapsed ? 'lg:sr-only' : ''
                  }`}
                >
                  {label}
                </div>
                <div className="space-y-0.5">
                  {available.map((item) => (
                    <button
                      key={item}
                      type="button"
                      title={item}
                      aria-label={item}
                      aria-current={item === page ? 'page' : undefined}
                      onClick={() => go(item)}
                      className={`relative flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium ${
                        collapsed ? 'lg:justify-center lg:px-0' : ''
                      } ${
                        page === item
                          ? 'bg-brand-soft font-semibold text-brand-deep before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-brand'
                          : 'text-muted hover:bg-canvas hover:text-ink'
                      }`}
                    >
                      <Icon name={navIcons[item]} size={18} />
                      <span className={collapsed ? 'lg:hidden' : ''}>{item}</span>
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </nav>

        <div className="relative shrink-0 border-t border-line p-2.5">
          <button
            type="button"
            onClick={() => toggle('sidebar')}
            aria-expanded={popover === 'sidebar'}
            aria-label="Sidebar profile menu"
            className={`flex min-h-12 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-canvas ${
              collapsed ? 'lg:justify-center lg:px-0' : ''
            }`}
          >
            <Avatar name={user} />
            <span className={`min-w-0 flex-1 ${collapsed ? 'lg:hidden' : ''}`}>
              <strong className="block truncate">{user}</strong>
              <span className="block truncate text-sm text-muted">{role}</span>
            </span>
            <Icon name="down" size={15} className={collapsed ? 'lg:hidden' : ''} />
          </button>
          {popover === 'sidebar' && (
            <div className={`${panel} bottom-[65px] left-2 w-[218px]`}>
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
                <Icon name="logout" size={16} /> Switch demo role / sign out
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
