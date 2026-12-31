import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'
import { iconButton } from './styles'

export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.showModal()
    return () => {
      el.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      className="m-auto max-h-[90dvh] w-[min(94vw,680px)] overflow-auto rounded-xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/60"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-surface px-5 py-2.5">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" className={iconButton} aria-label="Close dialog" onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  )
}
