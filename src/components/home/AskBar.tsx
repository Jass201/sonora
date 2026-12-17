import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, Bot, ExternalLink, Loader2, MessageCircle, Play, Save, Search, Sparkles, X } from 'lucide-react'
import { useDebounced } from '@/hooks/misc'
import { search } from '@/lib/spotify/api'
import { errorMessage } from '@/lib/spotify/client'
import type { Playlist, SearchResults, Track } from '@/lib/spotify/types'
import { ASSISTANT_URL, interpret, interpretWithClaude, resolve, type Turn } from '@/lib/assistant'
import { artistNames, cn, pickImage, uid } from '@/lib/utils'
import { usePlayer } from '@/store/player'
import { useSettings } from '@/store/settings'
import { useUI } from '@/store/ui'
import { getTopArtists } from '@/lib/spotify/api'
import { Artwork, Highlight } from '../ui/primitives'
import { Typewriter } from './Typewriter'

type Mode = 'search' | 'ask'
interface ChatMsg {
  id: string
  role: 'user' | 'assistant'
  text: string
  tracks?: Track[]
  title?: string
  pending?: boolean
  error?: boolean
  engine?: 'claude' | 'built-in'
}

export function AskBar() {
  const [mode, setMode] = useState<Mode>('search')
  const [q, setQ] = useState('')
  const [focused, setFocused] = useState(false)
  const [chat, setChat] = useState<ChatMsg[]>([])
  const [suggest, setSuggest] = useState<string[]>([])
  const aiKey = useSettings((s) => s.aiKey)
  const aiModel = useSettings((s) => s.aiModel)
  const input = useRef<HTMLInputElement>(null)
  const blurTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const navigate = useNavigate()
  const pushSearch = useSettings((s) => s.pushSearch)

  // Suggestions use your own top artist so they feel personal
  useEffect(() => {
    getTopArtists('short_term', 3)
      .then((r) => {
        const a = r.items[0]?.name
        setSuggest([a ? `Songs like ${a}` : 'Songs like Daft Punk', 'Something cosy for a rainy evening', 'Upbeat 2000s for the gym', 'Focus music without vocals'])
      })
      .catch(() => setSuggest(['Something cosy for a rainy evening', 'Upbeat 2000s for the gym', 'Focus music without vocals', 'Late-night R&B']))
  }, [])

  const ask = async (text: string) => {
    const prompt = text.trim()
    if (!prompt) return
    setQ('')
    const userMsg: ChatMsg = { id: uid(), role: 'user', text: prompt }
    const pendingId = uid()
    setChat((c) => [...c, userMsg, { id: pendingId, role: 'assistant', text: '', pending: true }])
    const history: Turn[] = chat.filter((m) => !m.pending && !m.error).map((m) => ({ role: m.role, text: m.text }))
    let engine: ChatMsg['engine'] = 'built-in'
    try {
      let plan = interpret(prompt)
      if (aiKey) {
        try {
          const top = await getTopArtists('medium_term', 8).then((r) => r.items.map((a) => a.name).join(', ')).catch(() => '')
          plan = await interpretWithClaude(prompt, history, aiKey, aiModel, top ? `Top artists: ${top}.` : 'No listening data.')
          engine = 'claude'
        } catch (e) {
          setChat((c) => [...c.slice(0, -1), { id: uid(), role: 'assistant', text: `Claude couldn’t answer (${errorMessage(e)}). Using the built-in assistant instead.`, error: true }, { id: pendingId, role: 'assistant', text: '', pending: true }])
        }
      }
      const tracks = await resolve(plan)
      setChat((c) => c.map((m) => (m.id === pendingId ? { ...m, pending: false, text: plan.reply, tracks, title: plan.title, engine } : m)))
    } catch (e) {
      setChat((c) => c.map((m) => (m.id === pendingId ? { ...m, pending: false, error: true, text: errorMessage(e) } : m)))
    }
  }

  const submit = () => {
    if (mode === 'ask') return void ask(q)
    if (q.trim()) {
      pushSearch(q)
      navigate(`/search?q=${encodeURIComponent(q.trim())}`)
    }
  }

  return (
    <section className="relative mx-auto w-full max-w-3xl px-4" aria-label="Search or ask">
      <motion.div
        layout
        className={cn(
          'relative rounded-[22px] border bg-surface/70 shadow-[0_24px_60px_-30px_rgb(0_0_0/0.8)] backdrop-blur-xl transition-colors',
          focused ? 'border-accent/60' : 'border-line-strong',
        )}
        style={focused ? { boxShadow: '0 0 0 5px color-mix(in srgb, var(--accent) 14%, transparent), 0 24px 60px -30px rgb(0 0 0 / 0.8)' } : undefined}
      >
        <div className="flex items-center gap-2 p-2">
          {/* mode switch */}
          <div className="flex shrink-0 rounded-full bg-surface-2 p-1" role="tablist" aria-label="Mode">
            {(
              [
                ['search', 'Search', Search],
                ['ask', 'Ask', Sparkles],
              ] as const
            ).map(([v, label, Icon]) => (
              <button
                key={v}
                role="tab"
                aria-selected={mode === v}
                onClick={() => {
                  setMode(v)
                  input.current?.focus()
                }}
                className={cn('relative flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition-colors', mode === v ? 'text-white' : 'text-muted hover:text-fg')}
              >
                {mode === v && <motion.span layoutId="ask-mode" className="absolute inset-0 rounded-full bg-accent" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
                <Icon className="relative h-4 w-4" />
                <span className="relative hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => {
              clearTimeout(blurTimer.current)
              setFocused(true)
            }}
            onBlur={() => {
              // delay so clicks inside the results still land
              blurTimer.current = setTimeout(() => setFocused(false), 160)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
              if (e.key === 'Escape') setQ('')
            }}
            placeholder={mode === 'search' ? 'Search songs, artists, albums and playlists' : 'Ask for music: a mood, a moment, “songs like…”'}
            aria-label={mode === 'search' ? 'Search music' : 'Ask the music assistant'}
            className="h-12 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-subtle md:text-lg"
          />
          {q && (
            <button onClick={() => setQ('')} aria-label="Clear" className="rounded-full p-2 text-muted hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          )}
          <button onClick={submit} disabled={!q.trim()} aria-label={mode === 'search' ? 'Search' : 'Send'} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fg text-bg transition-opacity disabled:opacity-25">
            <ArrowUp className="h-5 w-5" />
          </button>
        </div>

        {mode === 'search' && q.trim().length > 1 && focused && <LiveResults q={q.trim()} onGo={() => pushSearch(q)} />}
      </motion.div>

      {mode === 'ask' && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {chat.length === 0 &&
            suggest.map((s) => (
              <button key={s} onClick={() => void ask(s)} className="rounded-full border border-line bg-surface/50 px-3.5 py-1.5 text-sm text-fg/85 transition-colors hover:border-accent hover:text-accent">
                {s}
              </button>
            ))}
          <p className="w-full text-center text-[11px] text-subtle">
            {aiKey ? (
              <>Answers by Claude ({aiModel}) using your API key.</>
            ) : (
              <>Built-in assistant. For free-form chat, use the Claude assistant below.</>
            )}
          </p>
        </div>
      )}

      {mode === 'ask' && (
        <a
          href={ASSISTANT_URL}
          target="_blank"
          rel="noreferrer"
          className="group mx-auto mt-4 flex max-w-xl items-center gap-3 rounded-[14px] border border-line bg-surface/50 p-3 text-left transition-colors hover:border-accent"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-white">
            <MessageCircle className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[16px] font-semibold">Chat with Claude Opus 5.5</span>
            <span className="block text-xs text-muted">Free-form music chat on your own Claude plan. No API key or credits. Opens in Claude, then “Play in Sonora” brings the songs here.</span>
          </span>
          <ExternalLink className="h-4 w-4 shrink-0 text-muted group-hover:text-accent" />
        </a>
      )}

      {mode === 'ask' && chat.length > 0 && (
        <div className="mt-4 space-y-4">
          <AnimatePresence initial={false}>
            {chat.map((m) => (
              <ChatBubble key={m.id} m={m} />
            ))}
          </AnimatePresence>
          <div className="text-center">
            <button onClick={() => setChat([])} className="text-xs font-semibold text-muted hover:text-fg">
              Clear conversation
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function ChatBubble({ m }: { m: ChatMsg }) {
  const openCreate = useUI((s) => s.openCreatePlaylist)
  const [typed, setTyped] = useState(false)
  if (m.role === 'user')
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
        <p className="max-w-[80%] rounded-[18px] rounded-br-[6px] bg-accent px-4 py-2.5 text-white">{m.text}</p>
      </motion.div>
    )
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
      <span className={cn('mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', m.error ? 'bg-red-500/15 text-red-400' : 'bg-surface-3 text-accent')}>
        <Bot className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        {m.pending ? (
          <p className="flex items-center gap-2 pt-2 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Digging through the crates…
          </p>
        ) : (
          <Typewriter messages={[[{ text: m.text }]]} onProgress={(n) => n >= 1 && setTyped(true)} speed={14} className="pt-1.5 text-[15px] leading-relaxed text-fg/90" />
        )}
        {m.tracks && typed && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-3 overflow-hidden rounded-[14px] border border-line bg-surface/50">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <p className="truncate font-display text-base font-semibold">{m.title}</p>
              <div className="flex shrink-0 gap-1">
                <button onClick={() => openCreate(m.tracks)} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted hover:bg-hover hover:text-fg">
                  <Save className="h-3.5 w-3.5" /> Save
                </button>
                <button onClick={() => void usePlayer.getState().playTracks(m.tracks!, 0, { name: m.title ?? 'Assistant picks' })} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-xs font-semibold text-white">
                  <Play className="h-3.5 w-3.5" fill="currentColor" /> Play all
                </button>
              </div>
            </div>
            <ul className="max-h-[320px] overflow-y-auto p-1.5">
              {m.tracks.map((t, i) => (
                <li key={t.id}>
                  <button onClick={() => void usePlayer.getState().playTracks(m.tracks!, i, { name: m.title ?? 'Assistant picks' })} className="group flex w-full items-center gap-3 rounded-[10px] p-2 text-left hover:bg-hover">
                    <Artwork src={pickImage(t.album?.images, 64)} alt="" className="h-10 w-10 shrink-0" rounded="rounded-[4px]" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{t.name}</span>
                      <span className="block truncate text-xs text-muted">{artistNames(t.artists)}</span>
                    </span>
                    <Play className="h-4 w-4 text-muted opacity-0 group-hover:opacity-100" fill="currentColor" />
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </div>
    </motion.div>
  )
}

function LiveResults({ q, onGo }: { q: string; onGo: () => void }) {
  const dq = useDebounced(q, 220)
  const [r, setR] = useState<SearchResults | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    const ac = new AbortController()
    setLoading(true)
    search(dq, ['track', 'artist', 'album', 'playlist'], { limit: 4, signal: ac.signal })
      .then(setR)
      .catch(() => {})
      .finally(() => !ac.signal.aborted && setLoading(false))
    return () => ac.abort()
  }, [dq])
  const tracks = (r?.tracks?.items ?? []).filter(Boolean).slice(0, 4)
  const artists = (r?.artists?.items ?? []).filter(Boolean).slice(0, 3)
  const albums = (r?.albums?.items ?? []).filter(Boolean).slice(0, 3)
  const playlists = ((r?.playlists?.items ?? []).filter(Boolean) as Playlist[]).slice(0, 3)
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="grid gap-4 border-t border-line p-4 text-left md:grid-cols-2">
      <div>
        <p className="mb-1 text-xs font-semibold text-subtle">Songs {loading && <Loader2 className="ml-1 inline h-3 w-3 animate-spin" />}</p>
        {tracks.map((t, i) => (
          <button key={t.id} onMouseDown={(e) => e.preventDefault()} onClick={() => void usePlayer.getState().playTracks(tracks, i, { name: `Search “${q}”` })} className="flex w-full items-center gap-3 rounded-[10px] p-1.5 text-left hover:bg-hover">
            <Artwork src={pickImage(t.album?.images, 64)} alt="" className="h-9 w-9 shrink-0" rounded="rounded-[4px]" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">
                <Highlight text={t.name} query={q} />
              </span>
              <span className="block truncate text-xs text-muted">{artistNames(t.artists)}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {[
          ['Artists', artists.map((a) => ({ id: a.id, to: `/artist/${a.id}`, img: pickImage(a.images, 64), name: a.name, round: true }))],
          ['Albums', albums.map((a) => ({ id: a.id, to: `/album/${a.id}`, img: pickImage(a.images, 64), name: a.name, round: false }))],
          ['Playlists', playlists.map((p) => ({ id: p.id, to: `/playlist/${p.id}`, img: pickImage(p.images, 64), name: p.name, round: false }))],
        ].map(([label, items]) =>
          (items as { id: string; to: string; img?: string; name: string; round: boolean }[]).length ? (
            <div key={label as string}>
              <p className="mb-1 text-xs font-semibold text-subtle">{label as string}</p>
              <div className="flex flex-wrap gap-1.5">
                {(items as { id: string; to: string; img?: string; name: string; round: boolean }[]).map((it) => (
                  <Link key={it.id} to={it.to} onMouseDown={(e) => e.preventDefault()} className="flex max-w-[220px] items-center gap-2 rounded-full border border-line py-1 pl-1 pr-3 text-sm hover:border-accent">
                    <Artwork src={it.img} alt="" className="h-6 w-6 shrink-0" rounded={it.round ? 'rounded-full' : 'rounded-[3px]'} />
                    <span className="truncate">
                      <Highlight text={it.name} query={q} />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null,
        )}
        <Link to={`/search?q=${encodeURIComponent(q)}`} onClick={onGo} onMouseDown={(e) => e.preventDefault()} className="inline-block text-xs font-semibold text-accent hover:underline">
          See all results for “{q}” →
        </Link>
      </div>
    </motion.div>
  )
}
