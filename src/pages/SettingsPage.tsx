import { Avatar } from '../components/ui/Avatar'
import { Icon } from '../components/ui/Icon'
import { SectionTitle } from '../components/ui/SectionTitle'
import { card, field, ghost, primary, secondary } from '../components/ui/styles'
import type { Preferences, Role } from '../types/hris'

export function SettingsPage({
  prefs,
  onSavePrefs,
  user,
  role,
  signOut,
  openHelp,
}: {
  prefs: Preferences
  onSavePrefs: (p: Preferences) => Promise<void>
  user: string
  role: Role
  signOut: () => Promise<void>
  openHelp: () => void
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
      <form
        className={`${card} space-y-4 p-5`}
        onSubmit={async (e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          await onSavePrefs({
            name: String(form.get('name')),
            email: form.has('email'),
            weekly: form.has('weekly'),
          })
        }}
      >
        <SectionTitle
          title="Workspace preferences"
          subtitle="Saved to your Supabase notification preferences."
        />
        <label className="block space-y-1.5 font-semibold">
          Organization name
          <input className={field} name="name" defaultValue={prefs.name} required />
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="email"
            defaultChecked={prefs.email}
            className="size-5 accent-brand"
          />
          In-app reminders
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="weekly"
            defaultChecked={prefs.weekly}
            className="size-5 accent-brand"
          />
          Weekly summary preference
        </label>
        <button type="submit" className={primary}>
          Save preferences
        </button>
      </form>

      <section className={`${card} p-5`}>
        <SectionTitle
          title="Account & Access"
          subtitle="Authenticated via Supabase Auth and protected by PostgreSQL Row Level Security."
        />
        <div className="my-4 flex items-center gap-3">
          <Avatar name={user} />
          <div>
            <b>{user}</b>
            <p className="text-muted">{role}</p>
          </div>
        </div>
        <button type="button" className={secondary} onClick={() => void signOut()}>
          <Icon name="logout" size={16} />
          Sign out
        </button>
        <button type="button" className={`${ghost} ml-2`} onClick={openHelp}>
          Get help
        </button>
      </section>
    </div>
  )
}
