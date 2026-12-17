import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { motion } from 'framer-motion'
import { Check, Copy, ExternalLink, Loader2, ShieldCheck } from 'lucide-react'
import { beginLogin, clientIdFromEnv, completeLogin, getClientId, getRedirectUri, setClientId } from '@/lib/spotify/auth'
import { errorMessage } from '@/lib/spotify/client'
import { useAuth } from '@/store/auth'
import { useSettings } from '@/store/settings'
import { Button } from '@/components/ui/primitives'
import { Logo } from '@/components/layout/Sidebar'

export function LoginPage() {
  const [clientId, setId] = useState(getClientId())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const fromEnv = clientIdFromEnv()
  const redirect = getRedirectUri()
  const loopbackWarning = window.location.hostname === 'localhost'

  const login = async () => {
    setError(null)
    if (!fromEnv) {
      if (!/^[0-9a-f]{32}$/i.test(clientId.trim())) return setError('That does not look like a Spotify Client ID (32 hexadecimal characters).')
      setClientId(clientId)
    }
    setBusy(true)
    try {
      await beginLogin()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <div className="grain relative flex min-h-dvh items-center justify-center overflow-y-auto overflow-x-hidden p-6">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <motion.div animate={{ scale: [1, 1.15, 1], rotate: [0, 20, 0] }} transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }} className="absolute -left-40 -top-40 h-[600px] w-[600px] rounded-full bg-[#ff7a45]/20 blur-[120px]" />
        <motion.div animate={{ scale: [1.1, 1, 1.1], rotate: [0, -20, 0] }} transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }} className="absolute -bottom-40 -right-40 h-[600px] w-[600px] rounded-full bg-[#d6a24a]/15 blur-[120px]" />
      </div>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} className="glass relative w-full max-w-md rounded-[8px] p-8 shadow-[var(--shadow)]">
        <Logo />
        <h1 className="mt-8 font-display text-4xl font-semibold" style={{ lineHeight: 1.05, letterSpacing: '-0.03em' }}>
          Your records, <span className="italic text-accent">beautifully</span> kept.
        </h1>
        <p className="mt-2 text-sm text-muted">Connect your Spotify account to browse your library, discover music and control playback.</p>

        {!fromEnv && (
          <div className="mt-6">
            <label htmlFor="cid" className="mb-1.5 block text-xs font-semibold text-muted">
              Spotify Client ID
            </label>
            <input id="cid" value={clientId} onChange={(e) => setId(e.target.value)} placeholder="32-character Client ID" spellCheck={false} className="h-11 w-full rounded-xl border border-line bg-surface-2 px-4 font-mono text-sm outline-none focus:border-accent" />
            <p className="mt-1.5 text-[11px] text-subtle">Only the public Client ID is needed — never a client secret. Stored in this browser only.</p>
          </div>
        )}

        <div className="mt-4 rounded-[6px] bg-surface-2/70 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-subtle">Redirect URI to register</p>
          <div className="mt-1 flex items-center gap-2">
            <code className="flex-1 truncate text-xs">{redirect}</code>
            <button
              onClick={() => {
                void navigator.clipboard.writeText(redirect)
                setCopied(true)
                setTimeout(() => setCopied(false), 1500)
              }}
              aria-label="Copy redirect URI"
              className="rounded-lg p-1.5 text-muted hover:bg-hover hover:text-fg"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
          {loopbackWarning && <p className="mt-2 text-[11px] text-amber-400">Spotify rejects “localhost”. Open the app at http://127.0.0.1:5173 instead.</p>}
        </div>

        {error && <p className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}

        <Button onClick={() => void login()} disabled={busy} className="mt-6 h-12 w-full !bg-[#1db954] text-base !text-black !shadow-[0_12px_40px_-10px_#1db954]">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <SpotifyGlyph />} Log in with Spotify
        </Button>

        <div className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-subtle">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            Secure OAuth 2.0 with PKCE. Full-track playback requires Spotify Premium; apps in Spotify's Personal tier also require the app owner to have Premium and only allow allow-listed users.{' '}
            <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-muted underline hover:text-fg">
              Developer Dashboard <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </div>
      </motion.div>
    </div>
  )
}

function SpotifyGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.52 17.34c-.24.36-.66.48-1.02.24-2.82-1.74-6.36-2.1-10.56-1.14-.42.12-.78-.18-.9-.54-.12-.42.18-.78.54-.9 4.56-1.02 8.52-.6 11.64 1.32.42.18.48.66.3 1.02zm1.44-3.3c-.3.42-.84.6-1.26.3-3.24-1.98-8.16-2.58-11.94-1.38-.48.12-1.02-.12-1.14-.6-.12-.48.12-1.02.6-1.14C9.6 9.9 15 10.56 18.72 12.84c.36.18.54.78.24 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.3c-.6.18-1.2-.18-1.38-.72-.18-.6.18-1.2.72-1.38 4.26-1.26 11.28-1.02 15.72 1.62.54.3.72 1.02.42 1.56-.3.42-1.02.6-1.56.3z" />
    </svg>
  )
}

export function CallbackPage() {
  const navigate = useNavigate()
  const setLoggedIn = useAuth((s) => s.setLoggedIn)
  const landing = useSettings((s) => s.landingPage)
  const [error, setError] = useState<string | null>(null)
  const ran = useRef(false)

  useEffect(() => {
    if (ran.current) return // StrictMode double-invocation would reuse the one-time code
    ran.current = true
    completeLogin(window.location.search)
      .then(() => {
        setLoggedIn(true)
        navigate(sessionStorage.getItem('sonora.pendingAsk') ? '/ask' : landing, { replace: true })
      })
      .catch((e) => setError(errorMessage(e)))
  }, [navigate, setLoggedIn, landing])

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      {error ? (
        <>
          <p className="max-w-md text-sm text-red-400">{error}</p>
          <Button variant="secondary" onClick={() => navigate('/login', { replace: true })}>
            Back to login
          </Button>
        </>
      ) : (
        <>
          <Loader2 className="h-6 w-6 animate-spin text-accent" />
          <p className="text-sm text-muted">Connecting to Spotify…</p>
        </>
      )}
    </div>
  )
}
