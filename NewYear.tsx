// New Year 2027 celebration: a countdown banner on Home, a one-time greeting with confetti,
// and a small sparkle on the header logo.
// Everything here switches itself off after 7 January 2027, so no follow-up change is needed.
// Times follow the clock on the person's own device.
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from './supabaseClient'
import { useAuth } from './AuthContext'

const SEASON_START = new Date(2026, 11, 31).getTime()
const MIDNIGHT = new Date(2027, 0, 1).getTime()
const SEASON_END = new Date(2027, 0, 8).getTime()

const GOLD = '#FBBF24'
const CONFETTI = [GOLD, '#FDE68A', '#22C55E', '#86EFAC', '#FFFFFF', '#F97316']

type Phase = 'off' | 'countdown' | 'newyear'

function phaseAt(t: number): Phase {
  if (t < SEASON_START || t >= SEASON_END) return 'off'
  return t < MIDNIGHT ? 'countdown' : 'newyear'
}

// Ticks every second during the countdown, once a minute otherwise.
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (now >= SEASON_END) return
    const wait = phaseAt(now) === 'countdown' ? 1000 : 60000
    const timer = window.setTimeout(() => setNow(Date.now()), wait)
    return () => window.clearTimeout(timer)
  }, [now])
  return now
}

function readFlag(key: string): boolean {
  try { return localStorage.getItem(key) === '1' } catch { return false }
}

function saveFlag(key: string) {
  try { localStorage.setItem(key, '1') } catch { /* storage blocked: it may show again */ }
}

const STYLES = `
.fx-ny p { margin: 0; }
@keyframes fx-ny-fall {
  0% { transform: translate3d(0, -12vh, 0) rotate(0deg); opacity: 1; }
  85% { opacity: 1; }
  100% { transform: translate3d(var(--drift), 108vh, 0) rotate(720deg); opacity: 0; }
}
@keyframes fx-ny-twinkle { 0%, 100% { opacity: .25; transform: scale(.7); } 50% { opacity: 1; transform: scale(1.1); } }
@keyframes fx-ny-rise { from { opacity: 0; transform: translateY(24px) scale(.96); } to { opacity: 1; transform: none; } }
.fx-ny-piece { position: absolute; top: 0; opacity: 0; animation: fx-ny-fall linear 3 both; }
.fx-ny-star { position: absolute; animation: fx-ny-twinkle 2.2s ease-in-out infinite; }
.fx-ny-card { animation: fx-ny-rise .45s ease-out both; }
@media (prefers-reduced-motion: reduce) {
  .fx-ny-piece { display: none; }
  .fx-ny-star, .fx-ny-card { animation: none; }
}
`

function Star({ size, style }: { size: number; style?: CSSProperties }) {
  return (
    <svg className="fx-ny-star" width={size} height={size} viewBox="0 0 24 24" fill={GOLD} style={style} aria-hidden="true">
      <path d="M12 0c1.2 7 5 10.8 12 12-7 1.2-10.8 5-12 12-1.2-7-5-10.8-12-12C7 10.8 10.8 7 12 0Z" />
    </svg>
  )
}

const CARD: CSSProperties = {
  position: 'relative',
  overflow: 'hidden',
  color: 'white',
  background: 'radial-gradient(120% 140% at 100% 0%, #1F7A45 0%, #14532D 45%, #0B2E1A 100%)',
}

function Stars() {
  return (
    <>
      <Star size={16} style={{ top: 12, right: 44 }} />
      <Star size={9} style={{ top: 38, right: 22, animationDelay: '.7s' }} />
      <Star size={11} style={{ bottom: 16, right: 78, animationDelay: '1.3s' }} />
    </>
  )
}

/** Small sparkle beside the header logo. */
export function NewYearMark({ children }: { children: ReactNode }) {
  const now = useNow()
  if (phaseAt(now) === 'off') return <>{children}</>
  return (
    <div style={{ position: 'relative' }}>
      <style>{STYLES}</style>
      {children}
      <Star size={11} style={{ top: -4, right: -7 }} />
      <Star size={7} style={{ top: 7, right: -12, animationDelay: '.9s' }} />
    </div>
  )
}

/** Home banner: counts down to midnight, then wishes a happy New Year. */
export function NewYearBanner() {
  const now = useNow()
  const [hidden, setHidden] = useState(() => readFlag('farmxie_ny2027_banner'))
  const phase = phaseAt(now)
  if (phase === 'off' || (phase === 'newyear' && hidden)) return null

  const left = Math.max(0, Math.floor((MIDNIGHT - now) / 1000))
  const units = [
    { label: 'Hours', value: Math.floor(left / 3600) },
    { label: 'Minutes', value: Math.floor((left % 3600) / 60) },
    { label: 'Seconds', value: left % 60 },
  ]

  return (
    <div className="fx-ny" style={{ ...CARD, borderRadius: 16, padding: '16px 16px 18px', marginBottom: 16, boxShadow: '0 8px 20px rgba(20,83,45,0.28)' }}>
      <style>{STYLES}</style>
      <Stars />
      <p style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1.6, textTransform: 'uppercase', color: GOLD }}>
        {phase === 'countdown' ? 'Counting down to' : 'Welcome to'}
      </p>
      <p style={{ fontSize: 24, fontWeight: 800, marginTop: 4, lineHeight: 1.15 }}>
        {phase === 'countdown' ? 'New Year 2027' : 'Happy New Year 2027'}
      </p>
      {phase === 'countdown' ? (
        <div role="timer" style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          {units.map((u) => (
            <div key={u.label} style={{ flex: 1, textAlign: 'center', padding: '8px 4px', borderRadius: 12, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.14)' }}>
              <p style={{ fontSize: 22, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{String(u.value).padStart(2, '0')}</p>
              <p style={{ fontSize: 9.5, fontWeight: 700, opacity: 0.75, textTransform: 'uppercase', letterSpacing: 0.8 }}>{u.label}</p>
            </div>
          ))}
        </div>
      ) : (
        <>
          <p style={{ fontSize: 12.5, lineHeight: 1.5, opacity: 0.88, marginTop: 8 }}>
            May your fields be fruitful and your business grow. Thank you for growing with Farmxie.
          </p>
          <button
            type="button"
            aria-label="Hide New Year banner"
            onClick={() => { saveFlag('farmxie_ny2027_banner'); setHidden(true) }}
            style={{ position: 'absolute', top: 6, right: 6, width: 28, height: 28, border: 'none', background: 'transparent', color: 'white', opacity: 0.7, fontSize: 18, cursor: 'pointer' }}>
            ×
          </button>
        </>
      )}
    </div>
  )
}

function Confetti() {
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }} aria-hidden="true">
      {Array.from({ length: 70 }, (_, i) => (
        <span
          key={i}
          className="fx-ny-piece"
          style={{
            left: `${(i * 37) % 100}%`,
            width: 6 + (i % 3) * 2,
            height: i % 4 === 0 ? 6 + (i % 3) * 2 : 12,
            borderRadius: i % 4 === 0 ? '50%' : 2,
            background: CONFETTI[i % CONFETTI.length],
            animationDelay: `${(i % 14) * 0.18}s`,
            animationDuration: `${2.8 + (i % 7) * 0.35}s`,
            ['--drift' as string]: `${((i * 23) % 90) - 45}px`,
          }}
        />
      ))}
    </div>
  )
}

/** Full greeting with confetti, shown once per account on this device from midnight. */
export function NewYearCelebration() {
  const now = useNow()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const button = useRef<HTMLButtonElement>(null)

  // Never interrupt sign-in, payment returns, the admin area or the company dashboard.
  const quietPage = /^\/(login|register|forgot-password|reset-password|choose-username|staff-invite|unsubscribe|admin|company(\/|$))|verify$/.test(pathname)
  const due = phaseAt(now) === 'newyear' && !!user && !quietPage
  const key = user ? `farmxie_ny2027_greeted_${user.id}` : ''

  useEffect(() => {
    if (!due || !user || readFlag(key)) return
    let alive = true
    const show = (fullName: string) => {
      if (!alive) return
      setName(fullName.trim().split(/\s+/)[0] || '')
      setOpen(true)
      saveFlag(key)
    }
    supabase.from('profiles').select('full_name').eq('user_id', user.id).maybeSingle().then(
      ({ data }: { data: any }) => show(data?.full_name || ''),
      () => show(''),
    )
    return () => { alive = false }
  }, [due, key])

  useEffect(() => {
    if (!open) return
    button.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open || !user) return null

  return (
    <div className="fx-ny" onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 8500, background: 'rgba(3,18,9,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 22 }}>
      <style>{STYLES}</style>
      <div
        className="fx-ny-card"
        role="dialog"
        aria-modal="true"
        aria-label="Happy New Year 2027"
        onClick={(e) => e.stopPropagation()}
        style={{ ...CARD, width: '100%', maxWidth: 360, borderRadius: 26, padding: '34px 24px 22px', textAlign: 'center', border: '1px solid rgba(251,191,36,0.35)', boxShadow: '0 24px 60px rgba(0,0,0,0.45)' }}>
        <Stars />
        <Star size={14} style={{ top: 26, left: 30, animationDelay: '.4s' }} />
        <img src="/logo.png?v=2" alt="" width={58} height={58} style={{ display: 'block', margin: '0 auto', background: 'white', borderRadius: '50%', padding: 6 }} />
        <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: 2.4, textTransform: 'uppercase', color: GOLD, marginTop: 18 }}>Happy New Year</p>
        <p style={{ fontSize: 64, fontWeight: 900, lineHeight: 1, marginTop: 6, color: GOLD, letterSpacing: 1 }}>2027</p>
        {name && <p style={{ fontSize: 17, fontWeight: 800, marginTop: 16, overflowWrap: 'anywhere' }}>{name},</p>}
        <p style={{ fontSize: 13.5, lineHeight: 1.6, opacity: 0.9, marginTop: name ? 4 : 16 }}>
          wishing you a fruitful harvest, a growing business and good health. Thank you for growing with Farmxie.
        </p>
        <button
          ref={button}
          type="button"
          onClick={() => { setOpen(false); navigate('/create') }}
          style={{ width: '100%', marginTop: 22, padding: 13, borderRadius: 14, border: 'none', background: GOLD, color: '#14532D', fontSize: 14, fontWeight: 800, cursor: 'pointer' }}>
          Share a New Year wish
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          style={{ width: '100%', marginTop: 8, padding: 10, border: 'none', background: 'transparent', color: 'white', opacity: 0.8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
          Continue
        </button>
      </div>
      <Confetti />
    </div>
  )
}
