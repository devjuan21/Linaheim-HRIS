import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'

export type ThemeMode = 'light' | 'dark'

const STORAGE_KEY = 'hris-linaheim-theme'

type ThemeContextValue = {
  theme: ThemeMode
  isTransitioning: boolean
  toggleTheme: (triggerEl?: HTMLElement | null) => void
  setThemeMode: (next: ThemeMode, triggerEl?: HTMLElement | null) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light'
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // ignore storage errors
  }
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function applyThemeToDom(next: ThemeMode) {
  const isDark = next === 'dark'
  if (document.documentElement.classList.contains('dark') !== isDark) {
    document.documentElement.classList.toggle('dark', isDark)
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // ignore storage errors
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const transitioningRef = useRef(false)
  const transitionSeqRef = useRef(0)

  const setThemeMode = useCallback(
    (next: ThemeMode, triggerEl?: HTMLElement | null) => {
      if (next === theme || transitioningRef.current) return

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const docWithTransition = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>
          finished: Promise<void>
        }
      }

      if (!docWithTransition.startViewTransition || reducedMotion) {
        applyThemeToDom(next)
        setTheme(next)
        return
      }

      transitioningRef.current = true
      setIsTransitioning(true)
      const seq = ++transitionSeqRef.current

      const rect = triggerEl?.getBoundingClientRect()
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 48
      const y = rect ? rect.top + rect.height / 2 : 28
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      )

      const goingDark = next === 'dark'
      document.documentElement.dataset.themeTransition = goingDark ? 'to-dark' : 'to-light'

      const transition = docWithTransition.startViewTransition(() => {
        flushSync(() => {
          applyThemeToDom(next)
          setTheme(next)
        })
      })

      transition.ready
        .then(() => {
          if (seq !== transitionSeqRef.current) return
          const clipPath = goingDark
            ? [`circle(0px at ${x}px ${y}px)`, `circle(${maxRadius}px at ${x}px ${y}px)`]
            : [`circle(${maxRadius}px at ${x}px ${y}px)`, `circle(0px at ${x}px ${y}px)`]

          document.documentElement.animate(
            { clipPath },
            {
              duration: 520,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'both',
              pseudoElement: goingDark
                ? '::view-transition-new(root)'
                : '::view-transition-old(root)',
            },
          )
        })
        .catch(() => {})

      transition.finished.finally(() => {
        if (seq !== transitionSeqRef.current) return
        // Defer re-enabling CSS transitions by one frame so settled elements never re-animate
        requestAnimationFrame(() => {
          if (seq !== transitionSeqRef.current) return
          delete document.documentElement.dataset.themeTransition
          transitioningRef.current = false
          setIsTransitioning(false)
        })
      })
    },
    [theme],
  )

  const toggleTheme = useCallback(
    (triggerEl?: HTMLElement | null) => {
      setThemeMode(theme === 'dark' ? 'light' : 'dark', triggerEl)
    },
    [theme, setThemeMode],
  )

  return (
    <ThemeContext.Provider value={{ theme, isTransitioning, toggleTheme, setThemeMode }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
