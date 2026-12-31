import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/ui/Icon'
import { Logo } from '../components/ui/Logo'
import { field, primary } from '../components/ui/styles'
import { updateAccountPassword } from '../services/authService'

export function ResetPasswordPage({ onComplete }: { onComplete: () => Promise<void> }) {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      await updateAccountPassword(password)
      setDone(true)
      await onComplete()
      setTimeout(() => navigate('/dashboard', { replace: true }), 1200)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-12">
      <div className="w-full max-w-[420px] rounded-xl border border-line bg-surface p-6 shadow-panel">
        <Logo />
        <h1 className="mt-6 text-2xl font-bold tracking-tight">Set a new password</h1>
        <p className="mt-1 text-sm text-muted">
          Choose a strong password for your HRIS-Linaheim account.
        </p>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <label className="block space-y-1.5 font-semibold">
            New password
            <input
              type="password"
              className={field}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
              disabled={loading || done}
            />
          </label>
          <label className="block space-y-1.5 font-semibold">
            Confirm password
            <input
              type="password"
              className={field}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              minLength={8}
              required
              disabled={loading || done}
            />
          </label>

          {error && (
            <p role="alert" className="rounded-lg border border-brand-line bg-brand-soft p-3 text-sm text-brand-deep">
              {error}
            </p>
          )}
          {done && (
            <p role="status" className="rounded-lg border border-line bg-canvas p-3 text-sm text-ink">
              Password updated. Redirecting to your workspace...
            </p>
          )}

          <button type="submit" className={`${primary} w-full`} disabled={loading || done}>
            {loading ? 'Updating...' : 'Update password'} <Icon name="check" size={16} />
          </button>
        </form>
      </div>
    </main>
  )
}
