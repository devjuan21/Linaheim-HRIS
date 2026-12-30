import { useState, type FormEvent } from 'react'
import { Icon } from '../components/ui/Icon'
import { Logo } from '../components/ui/Logo'
import { field, primary } from '../components/ui/styles'
import { isSupabaseConfigured } from '../lib/supabase'
import { signInWithPassword } from '../services/authService'

export function LoginPage({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await signInWithPassword(email.trim(), password)
      await onSignedIn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Check your credentials.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-dvh bg-white md:grid-cols-[1fr_1fr]">
      <div className="grid content-center justify-items-center px-5 py-12">
        <div className="w-full max-w-[390px]">
          <Logo />
          <div className="mt-10 inline-flex rounded-full border border-brand-line bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-deep">
            SUPABASE AUTHENTICATION
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-[-.04em]">
            Sign in to HRIS-Linaheim
          </h1>
          <p className="mt-2 text-muted">
            Sign in with your Supabase workspace account.
          </p>

          {!isSupabaseConfigured && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-brand-line bg-brand-soft p-3 text-sm text-brand-deep"
            >
              <strong>Supabase not configured.</strong> Add <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env</code> (see <code>.env.example</code>)
              and run the migrations in <code>supabase/migrations/</code>.
            </div>
          )}

          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            <label className="block space-y-1.5 font-semibold">
              Work email
              <input
                type="email"
                className={field}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                required
                disabled={!isSupabaseConfigured || loading}
              />
            </label>
            <label className="block space-y-1.5 font-semibold">
              Password
              <input
                type="password"
                className={field}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                disabled={!isSupabaseConfigured || loading}
              />
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-brand-line bg-brand-soft p-3 text-sm text-brand-deep"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              className={`${primary} w-full`}
              disabled={!isSupabaseConfigured || loading}
            >
              {loading ? 'Signing in...' : 'Sign in'} <Icon name="arrow" size={17} />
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
            Protected by Supabase Authentication and PostgreSQL Row Level Security.
          </p>
        </div>
      </div>
    </main>
  )
}
