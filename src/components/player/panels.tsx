import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion, Reorder, useDragControls } from 'framer-motion'
import { Check, GripVertical, Laptop, ListMusic, Loader2, MicVocal, MonitorSpeaker, Moon, Save, Smartphone, Speaker, Trash2, Upload, X } from 'lucide-react'
import { usePlayer, type QueueItem } from '@/store/player'
import { useUI, toast } from '@/store/ui'
import { useSettings } from '@/store/settings'
import { getDevices } from '@/lib/spotify/api'
import type { Device } from '@/lib/spotify/types'
import { activeLineIndex, fetchLyrics, saveLocalLyrics, removeLocalLyrics, type Lyrics } from '@/lib/lyrics'
import { artistNames, cn, formatTime, pickImage } from '@/lib/utils'
import { errorMessage } from '@/lib/spotify/client'
import { usePosition } from '@/hooks/misc'
import { ImmersiveLyrics } from './ImmersiveLyrics'
import { Artwork, Button, EmptyState, ErrorState, IconButton } from '../ui/primitives'
import { Modal } from '../ui/overlays'

// ---------------- Side panel shell ----------------
export function SidePanel() {
  const panel = useUI((s) => s.panel)
  const setPanel = useUI((s) => s.setPanel)
  const nowPlayingOpen = useUI((s) => s.nowPlayingOpen)
  return (
    <AnimatePresence>
      {panel && !nowPlayingOpen && (
        <motion.aside
          key="panel"
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          className="panel fixed inset-x-2 bottom-[148px] top-2 z-40 flex flex-col overflow-hidden rounded-[8px] shadow-[var(--shadow)] md:inset-x-auto md:bottom-[104px] md:right-4 md:top-[76px] md:w-[380px]"
          aria-label={panel === 'queue' ? 'Queue' : panel === 'lyrics' ? 'Lyrics' : 'Devices'}
        >
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <h2 className="text-base font-semibold">{panel === 'queue' ? 'Queue' : panel === 'lyrics' ? 'Lyrics' : 'Connect to a device'}</h2>
            <IconButton label="Close panel" size="sm" onClick={() => setPanel(null)}>
              <X className="h-4 w-4" />
            </IconButton>
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-4">
            {panel === 'queue' && <QueueView />}
            {panel === 'lyrics' && <LyricsView compact />}
            {panel === 'devices' && <DevicesView />}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}

// ---------------- Queue ----------------
export function QueueView() {
  const current = usePlayer((s) => s.current)
  const upNext = usePlayer((s) => s.upNext)
  const context = usePlayer((s) => s.context)
  const { reorderQueue, clearQueue } = usePlayer.getState()
  const openCreate = useUI((s) => s.openCreatePlaylist)

  if (!current) return <EmptyState icon={<ListMusic className="h-6 w-6" />} title="Your queue is empty" description="Play something, or add songs with “Add to queue” from any track menu." />

  return (
    <div>
      <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-subtle">Now playing</p>
      <QueueRow item={current} active />
      <div className="mt-5 flex items-center justify-between px-2 pb-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-subtle">
          Up next {context && <span className="normal-case tracking-normal text-muted">· from {context.name}</span>}
        </p>
        <div className="flex gap-1">
          <IconButton label="Save queue as playlist" size="sm" disabled={!upNext.length} onClick={() => openCreate([current.track, ...upNext.map((i) => i.track)])}>
            <Save className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label="Clear queue" size="sm" disabled={!upNext.length} onClick={clearQueue}>
            <Trash2 className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>
      {upNext.length === 0 ? (
        <p className="px-2 py-6 text-center text-sm text-muted">Nothing queued. Right-click any track → Add to queue.</p>
      ) : (
        <Reorder.Group axis="y" values={upNext} onReorder={reorderQueue} className="space-y-0.5">
          {upNext.slice(0, 150).map((item) => (
            <DraggableQueueRow key={item.uid} item={item} />
          ))}
        </Reorder.Group>
      )}
      {upNext.length > 150 && <p className="py-3 text-center text-xs text-muted">+ {upNext.length - 150} more</p>}
    </div>
  )
}

function DraggableQueueRow({ item }: { item: QueueItem }) {
  const controls = useDragControls()
  return (
    <Reorder.Item value={item} dragListener={false} dragControls={controls} layout="position" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} whileDrag={{ scale: 1.02, boxShadow: '0 12px 30px -10px rgb(0 0 0 / 0.6)' }} className="rounded-xl bg-transparent">
      <QueueRow item={item} dragHandle={<button aria-label="Drag to reorder" onPointerDown={(e) => controls.start(e)} className="cursor-grab touch-none p-1 text-subtle hover:text-fg active:cursor-grabbing"><GripVertical className="h-4 w-4" /></button>} />
    </Reorder.Item>
  )
}

function QueueRow({ item, active, dragHandle }: { item: QueueItem; active?: boolean; dragHandle?: React.ReactNode }) {
  const { jumpTo, removeFromQueue } = usePlayer.getState()
  const t = item.track
  return (
    <div className={cn('group flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-hover', active && 'bg-hover')}>
      {dragHandle}
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onDoubleClick={() => !active && void jumpTo(item.uid)} onClick={(e) => e.detail === 1 && window.matchMedia('(pointer: coarse)').matches && !active && void jumpTo(item.uid)} title={active ? undefined : 'Double-click to play'}>
        <Artwork src={pickImage(t.album?.images, 64)} alt="" className="h-10 w-10 shrink-0" rounded="rounded-md" />
        <div className="min-w-0">
          <p className={cn('truncate text-sm font-medium', active && 'text-accent')}>{t.name}</p>
          <p className="truncate text-xs text-muted">{artistNames(t.artists)}</p>
        </div>
      </button>
      <span className="text-xs tabular-nums text-subtle">{formatTime(t.duration_ms)}</span>
      {!active && (
        <IconButton label={`Remove ${t.name} from queue`} size="sm" onClick={() => removeFromQueue(item.uid)} className="opacity-100 md:opacity-0 md:group-hover:opacity-100">
          <X className="h-3.5 w-3.5" />
        </IconButton>
      )}
    </div>
  )
}

// ---------------- Lyrics ----------------
export function LyricsView({ compact, large }: { compact?: boolean; large?: boolean }) {
  const track = usePlayer((s) => s.current?.track)
  const config = useSettings((s) => s.lyrics)
  const lyricsStyle = useSettings((s) => s.lyricsStyle)
  const setSettings = useSettings((s) => s.set)
  const seek = usePlayer((s) => s.seek)
  const [state, setState] = useState<{ loading: boolean; lyrics: Lyrics | null; error: string | null }>({ loading: false, lyrics: null, error: null })
  const [nonce, setNonce] = useState(0)
  const [following, setFollowing] = useState(true)
  const [mode, setMode] = useState<'full' | 'compact'>(compact ? 'compact' : 'full')
  const pos = usePosition(200)
  const container = useRef<HTMLDivElement>(null)
  const followTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!track) return
    const ac = new AbortController()
    setState({ loading: true, lyrics: null, error: null })
    fetchLyrics(track, config, ac.signal)
      .then((lyrics) => setState({ loading: false, lyrics, error: null }))
      .catch((e) => !ac.signal.aborted && setState({ loading: false, lyrics: null, error: errorMessage(e) }))
    return () => ac.abort()
  }, [track, config, nonce])

  const lines = state.lyrics?.lines ?? []
  const active = state.lyrics?.synced ? activeLineIndex(lines, pos + 250) : -1

  useEffect(() => {
    if (!following || active < 0) return
    const el = container.current?.querySelector<HTMLElement>(`[data-line="${active}"]`)
    el?.scrollIntoView({ block: 'center', behavior: document.documentElement.dataset.motion === 'off' ? 'auto' : 'smooth' })
  }, [active, following, mode])

  const onUserScroll = () => {
    setFollowing(false)
    clearTimeout(followTimer.current)
    followTimer.current = setTimeout(() => setFollowing(true), 5000)
  }

  const importFile = async (file: File) => {
    if (!track) return
    const text = await file.text()
    saveLocalLyrics(track.id, text)
    toast({ title: 'Lyrics imported', description: `Saved locally for “${track.name}”`, tone: 'success' })
    setNonce((n) => n + 1)
  }

  if (!track) return <EmptyState icon={<MicVocal className="h-6 w-6" />} title="Nothing playing" description="Start a song to see its lyrics." />

  const input = <input ref={fileInput} type="file" accept=".lrc,.txt,text/plain" className="hidden" onChange={(e) => e.target.files?.[0] && void importFile(e.target.files[0])} />

  if (state.loading)
    return (
      <div className="flex justify-center py-16 text-muted">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    )
  if (state.error) return <ErrorState message={state.error} onRetry={() => setNonce((n) => n + 1)} />
  if (!state.lyrics)
    return (
      <div className="px-2">
        {input}
        <EmptyState
          icon={<MicVocal className="h-6 w-6" />}
          title="No lyrics for this track"
          description={
            config.provider === 'endpoint' && config.endpoint
              ? 'Your lyrics provider has nothing for this song. You can import an .lrc file you are licensed to use.'
              : "Spotify's public API doesn't include lyrics. Import a synced .lrc file, or connect a licensed lyrics provider in Settings."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" onClick={() => fileInput.current?.click()}>
                <Upload className="h-4 w-4" /> Import .lrc
              </Button>
              <Link to="/settings#lyrics" className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-muted hover:bg-hover hover:text-fg">
                Lyrics settings
              </Link>
            </div>
          }
        />
      </div>
    )

  const isCompact = mode === 'compact' && state.lyrics.synced
  const visible = isCompact ? lines.map((l, i) => ({ l, i })).filter(({ i }) => Math.abs(i - Math.max(active, 0)) <= 2) : lines.map((l, i) => ({ l, i }))

  return (
    <div className="relative flex h-full flex-col">
      {input}
      <div className="flex items-center justify-between gap-2 px-2 pb-2 text-[11px] text-subtle">
        <span>
          {state.lyrics.synced ? 'Synced' : 'Unsynced'} · {state.lyrics.source}
        </span>
        <div className="flex items-center gap-1">
          {large && state.lyrics.synced && (
            <div className="mr-1 flex rounded-full bg-white/10 p-0.5" role="group" aria-label="Lyrics style">
              {(['stage', 'classic'] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setSettings({ lyricsStyle: v })}
                  aria-pressed={lyricsStyle === v}
                  className={cn('relative rounded-full px-3 py-1 font-semibold capitalize transition-colors', lyricsStyle === v ? 'text-black' : 'text-white/70 hover:text-white')}
                >
                  {lyricsStyle === v && <motion.span layoutId="lyrics-style" className="absolute inset-0 rounded-full bg-white" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                  <span className="relative">{v}</span>
                </button>
              ))}
            </div>
          )}
          {state.lyrics.synced && !(large && lyricsStyle === 'stage') && (
            <button onClick={() => setMode(mode === 'compact' ? 'full' : 'compact')} className="rounded-full px-2 py-1 font-semibold hover:bg-hover hover:text-fg">
              {mode === 'compact' ? 'Full' : 'Compact'}
            </button>
          )}
          {state.lyrics.source === 'Imported LRC' && (
            <button
              onClick={() => {
                removeLocalLyrics(track.id)
                setNonce((n) => n + 1)
              }}
              className="rounded-full px-2 py-1 font-semibold hover:bg-hover hover:text-fg"
            >
              Remove
            </button>
          )}
        </div>
      </div>
      {large && state.lyrics.synced && !isCompact && lyricsStyle === 'stage' ? (
        <div className="min-h-0 flex-1">
          <ImmersiveLyrics lines={lines} onSeek={(ms) => void seek(ms)} />
        </div>
      ) : (
      <div ref={container} onWheel={onUserScroll} onTouchMove={onUserScroll} className={cn('scroll-thin no-scrollbar flex-1 overflow-y-auto px-2', !isCompact && 'mask-fade-y py-[30%]')}>
        {visible.map(({ l, i }) => {
          const isActive = i === active
          const past = state.lyrics!.synced && i < active
          return (
            <motion.button
              key={i}
              layout={isCompact ? 'position' : false}
              data-line={i}
              onClick={() => state.lyrics!.synced && l.time >= 0 && void seek(l.time)}
              disabled={!state.lyrics!.synced}
              className={cn(
                'block w-full origin-left text-left font-bold tracking-tight transition-all duration-500',
                large ? 'py-2.5 text-3xl md:text-4xl' : compact ? 'py-1.5 text-lg' : 'py-2 text-2xl',
                state.lyrics!.synced ? (isActive ? 'scale-100 text-fg' : past ? 'text-fg/35 hover:text-fg/70' : 'text-fg/25 hover:text-fg/60') : 'cursor-default text-fg/80',
                !l.text && 'py-1',
              )}
              style={isActive ? { textShadow: '0 0 28px color-mix(in srgb, var(--dyn-1) 55%, transparent)' } : undefined}
            >
              {l.text || (state.lyrics!.synced ? '♪' : ' ')}
            </motion.button>
          )
        })}
      </div>
      )}
      <AnimatePresence>
        {!following && state.lyrics.synced && !(large && !isCompact && lyricsStyle === 'stage') && (
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            onClick={() => setFollowing(true)}
            className="glass absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-semibold"
          >
            Back to current line
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------------- Devices ----------------
const deviceIcon = (type: string) => (/smartphone|tablet/i.test(type) ? Smartphone : /computer/i.test(type) ? Laptop : /speaker|tv|avr|stb/i.test(type) ? Speaker : MonitorSpeaker)

export function DevicesView() {
  const sdkStatus = usePlayer((s) => s.sdkStatus)
  const sdkMessage = usePlayer((s) => s.sdkMessage)
  const sdkDeviceId = usePlayer((s) => s.sdkDeviceId)
  const remote = usePlayer((s) => s.remoteDevice)
  const selectDevice = usePlayer((s) => s.selectDevice)
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    setError(null)
    getDevices()
      .then((r) => setDevices(r.devices))
      .catch((e) => setError(errorMessage(e)))
  }, [nonce])

  const others = useMemo(() => (devices ?? []).filter((d) => d.id && d.id !== sdkDeviceId), [devices, sdkDeviceId])

  return (
    <div className="space-y-4 px-2">
      <button
        disabled={sdkStatus !== 'ready'}
        onClick={() => void selectDevice(null)}
        className={cn('flex w-full items-center gap-3 rounded-[6px] border p-3 text-left transition-colors', !remote ? 'border-accent/40 bg-accent/10' : 'border-line hover:bg-hover', sdkStatus !== 'ready' && 'opacity-70')}
      >
        <Laptop className={cn('h-5 w-5', !remote ? 'text-accent' : 'text-muted')} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">This browser</p>
          <p className="text-xs text-muted">
            {sdkStatus === 'ready' ? 'Sonora Web Player · full tracks' : sdkStatus === 'loading' ? 'Connecting…' : (sdkMessage ?? 'Unavailable')}
          </p>
        </div>
        {!remote && sdkStatus === 'ready' && <Check className="h-4 w-4 text-accent" />}
      </button>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-subtle">Other Spotify devices</p>
          <button onClick={() => setNonce((n) => n + 1)} className="text-xs font-semibold text-muted hover:text-fg">
            Refresh
          </button>
        </div>
        {error && <ErrorState compact message={error} onRetry={() => setNonce((n) => n + 1)} />}
        {!devices && !error && <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-muted" />}
        {devices && !others.length && <p className="rounded-[6px] bg-surface-2/60 p-4 text-sm text-muted">No other devices found. Open Spotify on your phone, desktop or speaker and it will appear here.</p>}
        <div className="space-y-1">
          {others.map((d) => {
            const Icon = deviceIcon(d.type)
            const selected = remote?.id === d.id
            return (
              <button
                key={d.id}
                disabled={d.is_restricted}
                onClick={() => void selectDevice({ id: d.id!, name: d.name, type: d.type })}
                className={cn('flex w-full items-center gap-3 rounded-[6px] p-3 text-left transition-colors hover:bg-hover disabled:opacity-40', selected && 'bg-accent/10')}
              >
                <Icon className={cn('h-5 w-5', selected ? 'text-accent' : 'text-muted')} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{d.name}</p>
                  <p className="text-xs text-muted">
                    {d.type}
                    {d.is_restricted ? ' · cannot be controlled' : ''}
                    {d.is_active ? ' · active' : ''}
                  </p>
                </div>
                {selected && <Check className="h-4 w-4 text-accent" />}
              </button>
            )
          })}
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-subtle">Controlling playback requires Spotify Premium. Audio quality, crossfade and normalization are set inside Spotify on each device.</p>
    </div>
  )
}

// ---------------- Sleep timer ----------------
export function SleepTimerModal() {
  const open = useUI((s) => s.sleepMenuOpen)
  const setOpen = useUI((s) => s.setSleepMenu)
  const endsAt = usePlayer((s) => s.sleepEndsAt)
  const endOfTrack = usePlayer((s) => s.sleepEndOfTrack)
  const setSleep = usePlayer((s) => s.setSleepTimer)
  const [custom, setCustom] = useState('20')
  const [, force] = useState(0)
  useEffect(() => {
    if (!open || !endsAt) return
    const t = setInterval(() => force((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [open, endsAt])
  const choose = (m: number | 'end' | null) => {
    setSleep(m)
    setOpen(false)
    if (m !== null) toast({ title: 'Sleep timer set', description: m === 'end' ? 'Stops at the end of this track.' : `Fades out in ${m} minutes.`, tone: 'success' })
  }
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Sleep timer">
      {(endsAt || endOfTrack) && (
        <div className="mb-4 flex items-center justify-between rounded-[6px] bg-accent/10 p-3 text-sm">
          <span className="flex items-center gap-2">
            <Moon className="h-4 w-4 text-accent" />
            {endOfTrack ? 'Stopping after this track' : `Fading out in ${formatTime(Math.max(0, endsAt! - Date.now()))}`}
          </span>
          <button onClick={() => choose(null)} className="text-xs font-semibold text-muted hover:text-fg">
            Turn off
          </button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {[15, 30, 45, 60].map((m) => (
          <button key={m} onClick={() => choose(m)} className="rounded-[6px] border border-line bg-surface-2 py-4 text-sm font-semibold transition-all hover:border-accent/40 hover:bg-accent/10 active:scale-95">
            {m} minutes
          </button>
        ))}
        <button onClick={() => choose('end')} className="col-span-2 rounded-[6px] border border-line bg-surface-2 py-3 text-sm font-semibold transition-all hover:border-accent/40 hover:bg-accent/10">
          End of track
        </button>
      </div>
      <form
        className="mt-4 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const n = Number(custom)
          if (n > 0 && n <= 600) choose(n)
        }}
      >
        <label className="sr-only" htmlFor="custom-sleep">Custom minutes</label>
        <input id="custom-sleep" type="number" min={1} max={600} value={custom} onChange={(e) => setCustom(e.target.value)} className="h-10 w-24 rounded-full border border-line bg-surface-2 px-4 text-sm outline-none focus:border-accent" />
        <span className="text-sm text-muted">minutes</span>
        <Button type="submit" className="ml-auto">Set custom</Button>
      </form>
      <p className="mt-4 text-xs text-subtle">Volume fades out gradually over the last 20 seconds, then playback pauses.</p>
    </Modal>
  )
}
