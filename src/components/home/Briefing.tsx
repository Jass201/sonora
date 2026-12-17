import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, LocateFixed, MapPin, Pause, Pencil, Play, Wind } from 'lucide-react'
import { useAuth } from '@/store/auth'
import { useHistory } from '@/store/history'
import { usePlayer } from '@/store/player'
import { useSettings } from '@/store/settings'
import { toast } from '@/store/ui'
import { browserLocation, findCity, geolocationGranted, getWeather, KIND, weatherSong, type Weather } from '@/lib/weather'
import { listenTime, weekTop, type WeekTop } from '@/lib/weekTop'
import { errorMessage } from '@/lib/spotify/client'
import type { Track } from '@/lib/spotify/types'
import { artistNames, cn, greeting, pickImage } from '@/lib/utils'
import { MOODS, moodTracks } from '@/pages/Discover'
import { Artwork, Badge } from '../ui/primitives'
import { VinylDisc } from '../player/PlayerBar'
import { Typewriter, type Message } from './Typewriter'

export type WeatherState = { s: 'loading' } | { s: 'need' } | { s: 'error'; msg: string } | { s: 'ready'; w: Weather }

export function useWeather() {
  const city = useSettings((s) => s.weatherCity)
  const useGeo = useSettings((s) => s.useGeolocation)
  const set = useSettings((s) => s.set)
  const [state, setState] = useState<WeatherState>({ s: 'loading' })

  const fromCoords = useCallback(async (lat: number, lon: number, name?: string) => {
    try {
      setState({ s: 'ready', w: await getWeather(lat, lon, name) })
    } catch (e) {
      setState({ s: 'error', msg: errorMessage(e) })
    }
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      if (city) return fromCoords(city.lat, city.lon, city.name)
      if (useGeo || (await geolocationGranted())) {
        try {
          const p = await browserLocation()
          if (alive) await fromCoords(p.lat, p.lon)
        } catch {
          if (alive) setState({ s: 'need' })
        }
      } else if (alive) setState({ s: 'need' })
    })()
    return () => {
      alive = false
    }
  }, [city, useGeo, fromCoords])

  const locate = async () => {
    setState({ s: 'loading' })
    try {
      const p = await browserLocation()
      set({ useGeolocation: true, weatherCity: null })
      await fromCoords(p.lat, p.lon)
    } catch (e) {
      toast({ title: 'No location', description: errorMessage(e), tone: 'error' })
      setState({ s: 'need' })
    }
  }
  const chooseCity = async (name: string) => {
    setState({ s: 'loading' })
    try {
      const c = await findCity(name)
      set({ weatherCity: c })
    } catch (e) {
      toast({ title: 'City not found', description: errorMessage(e), tone: 'error' })
      setState({ s: 'need' })
    }
  }
  return { state, locate, chooseCity }
}

export function Briefing() {
  const user = useAuth((s) => s.user)
  const entries = useHistory((s) => s.entries)
  const [top, setTop] = useState<WeekTop | null | undefined>(undefined)
  const [pick, setPick] = useState<Track | null | undefined>(undefined)
  const [done, setDone] = useState(0)
  const weather = useWeather()
  const name = user?.display_name?.split(' ')[0]

  useEffect(() => {
    weekTop(entries)
      .then(setTop)
      .catch(() => setTop(null))
    // only once per visit; the log grows while you listen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const kind = weather.state.s === 'ready' ? weather.state.w.kind : null
  useEffect(() => {
    if (!kind) return
    setPick(undefined)
    weatherSong(kind)
      .then(setPick)
      .catch(() => setPick(null))
  }, [kind])

  const messages = useMemo<(Message | null)[]>(() => {
    const m: (Message | null)[] = [[{ text: `${greeting()}, ` }, { text: `${name ?? 'friend'}.`, em: true, accent: true }]]
    if (top === undefined) m.push(null)
    else if (top === null) m.push([{ text: 'I haven’t heard much from you this week yet. Play a few songs and I’ll keep count.' }])
    else {
      const big = top.ms >= 864e5
      m.push([
        { text: 'This week you kept coming back to ' },
        { text: top.track.name, em: true },
        { text: ` by ${artistNames(top.track.artists)}: ` },
        { text: `${top.plays} ${top.plays === 1 ? 'play' : 'plays'}`, accent: true },
        { text: ' and ' },
        { text: listenTime(top.ms), accent: true },
        { text: big ? ' of listening. That’s more than a whole day!' : top.source === 'spotify' ? ' of listening, give or take.' : ' of listening.' },
      ])
    }
    const ws = weather.state
    if (ws.s === 'loading') m.push(null)
    else if (ws.s === 'need') m.push([{ text: 'Want the weather too? Share your location or pick a city below, and I’ll find a song to match it.' }])
    else if (ws.s === 'error') m.push([{ text: 'I couldn’t reach the weather service just now.' }])
    else {
      const w = ws.w
      m.push([{ text: `Outside in ${w.place} it’s ` }, { text: `${w.temp}°`, accent: true }, { text: ` and ${KIND[w.kind].label}, with a high of ${w.high}° and a low of ${w.low}°.` }])
      if (pick === undefined) m.push(null)
      else if (pick) m.push([{ text: `Weather like this calls for ${KIND[w.kind].vibe}. Try ` }, { text: pick.name, em: true, accent: true }, { text: ` by ${artistNames(pick.artists)}.` }])
    }
    return m
  }, [name, top, weather.state, pick])

  return (
    <section className="mx-auto flex max-w-5xl flex-col items-center px-4 pt-6 text-center md:pt-12" aria-label="Your briefing">
      <p className="text-sm text-muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <Typewriter
        className="mt-2 cursor-default"
        messages={messages}
        onProgress={setDone}
        render={(i, node) =>
          i === 0 ? (
            <h1 className="block font-display text-5xl font-semibold md:text-7xl 3xl:text-8xl" style={{ lineHeight: 1.02, letterSpacing: '-0.035em' }}>
              {node}
            </h1>
          ) : (
            <p className="mx-auto mt-4 block max-w-3xl font-display text-xl leading-snug text-fg/85 md:text-[26px] 3xl:text-[30px]" style={{ textWrap: 'balance' }}>
              {node}
            </p>
          )
        }
      />

      <div className="mt-10 flex w-full flex-wrap justify-center gap-4 text-left [&>*]:w-full md:[&>*]:w-[calc((100%-2rem)/3)]">
        <AnimatePresence>
          {done > 1 && top && <TopSongCard key="top" top={top} />}
          {done > 2 && <WeatherCard key="weather" state={weather.state} onLocate={weather.locate} onCity={weather.chooseCity} />}
          {done > 3 && pick && kind && <PickCard key="pick" track={pick} mood={KIND[kind].mood} label={KIND[kind].label} />}
        </AnimatePresence>
      </div>
    </section>
  )
}

const cardMotion = {
  initial: { opacity: 0, y: 18, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: { type: 'spring' as const, stiffness: 220, damping: 24 },
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div {...cardMotion} className={cn('relative overflow-hidden rounded-[14px] border border-line bg-surface/60 p-4 backdrop-blur-xl', className)}>
      {children}
    </motion.div>
  )
}

function PlayToggle({ tracks, ctx, label }: { tracks: Track[]; ctx: { name: string; path?: string }; label: string }) {
  const current = usePlayer((s) => s.current?.track.id)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const mine = current === tracks[0]?.id
  return (
    <button
      onClick={() => (mine ? void usePlayer.getState().togglePlay() : void usePlayer.getState().playTracks(tracks, 0, ctx))}
      aria-label={mine && isPlaying ? `Pause ${label}` : `Play ${label}`}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-white shadow-[0_8px_24px_-8px_var(--accent)] transition-transform hover:scale-105 active:scale-95"
    >
      {mine && isPlaying ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
    </button>
  )
}

function TopSongCard({ top }: { top: WeekTop }) {
  const playing = usePlayer((s) => s.isPlaying && s.current?.track.id === top.track.id)
  const share = top.totalMs ? Math.round((top.ms / top.totalMs) * 100) : 0
  return (
    <Card>
      <p className="flex items-center gap-2 text-xs font-medium text-accent">
        Your song of the week <Badge tone={top.source === 'sonora' ? 'local' : 'default'}>{top.source === 'sonora' ? 'Measured' : 'Estimated'}</Badge>
      </p>
      <div className="mt-3 flex items-center gap-4">
        <VinylDisc src={pickImage(top.track.album?.images, 128)} playing={playing} className="h-20 shrink-0" label="60%" />
        <div className="min-w-0 flex-1">
          <Link to={`/album/${top.track.album?.id}`} className="block truncate font-display text-lg font-semibold hover:underline">
            {top.track.name}
          </Link>
          <p className="truncate text-sm text-muted">{artistNames(top.track.artists)}</p>
        </div>
        <PlayToggle tracks={[top.track]} ctx={{ name: 'Song of the week' }} label={top.track.name} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
        <div>
          <dt className="text-[11px] text-subtle">Plays</dt>
          <dd className="font-display text-xl font-semibold tabular-nums">{top.plays}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-[11px] text-subtle">Listened</dt>
          <dd className="font-display text-xl font-semibold">{listenTime(top.ms)}</dd>
        </div>
      </dl>
      {share > 0 && (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
            <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, share)}%` }} transition={{ delay: 0.3, duration: 0.9, ease: 'easeOut' }} className="h-full rounded-full bg-accent" />
          </div>
          <p className="mt-1 text-[11px] text-subtle">{share}% of your listening this week</p>
        </div>
      )}
    </Card>
  )
}

function WeatherCard({ state, onLocate, onCity }: { state: WeatherState; onLocate: () => void; onCity: (name: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [city, setCity] = useState('')
  const form = (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (city.trim()) {
          onCity(city.trim())
          setEditing(false)
        }
      }}
      className="mt-3 flex gap-2"
    >
      <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City, e.g. Amsterdam" aria-label="City" className="h-10 min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-4 text-sm outline-none focus:border-accent" />
      <button type="submit" className="h-10 rounded-full bg-fg/10 px-4 text-sm font-semibold hover:bg-fg/15">
        Set
      </button>
    </form>
  )
  if (state.s === 'loading')
    return (
      <Card className="flex min-h-[200px] items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted" />
      </Card>
    )
  if (state.s !== 'ready')
    return (
      <Card>
        <p className="text-xs font-medium text-accent">Today’s weather</p>
        <p className="mt-2 text-sm text-muted">{state.s === 'error' ? state.msg : 'Sonora can match music to your weather. Your location is only used to look up the forecast.'}</p>
        <button onClick={onLocate} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-white">
          <LocateFixed className="h-4 w-4" /> Use my location
        </button>
        {form}
      </Card>
    )
  const w = state.w
  const k = KIND[w.kind]
  return (
    <Card>
      <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full opacity-30 blur-3xl" style={{ background: w.kind === 'sunny' ? '#ffb347' : w.kind === 'clear-night' ? '#6d7bd8' : w.kind === 'rain' || w.kind === 'drizzle' || w.kind === 'storm' ? '#4f8fd8' : '#9aa5b1' }} />
      <p className="relative flex items-center justify-between text-xs font-medium text-accent">
        <span>Today’s weather</span>
        <button onClick={() => setEditing((e) => !e)} className="flex items-center gap-1 text-muted hover:text-fg" aria-label="Change city">
          <MapPin className="h-3 w-3" /> {w.place} <Pencil className="h-3 w-3" />
        </button>
      </p>
      <div className="relative mt-3 flex items-center gap-4">
        <motion.span animate={{ y: [0, -5, 0] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }} className="text-fg">
          <k.icon className="h-14 w-14" strokeWidth={1.4} />
        </motion.span>
        <div>
          <p className="font-display text-5xl font-semibold leading-none">{w.temp}°</p>
          <p className="mt-1 text-sm capitalize text-muted">{k.label}</p>
        </div>
      </div>
      <div className="relative mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-muted">
        <span>
          High <b className="text-fg">{w.high}°</b> · Low <b className="text-fg">{w.low}°</b>
        </span>
        <span>Feels like {w.feels}°</span>
        <span className="flex items-center gap-1">
          <Wind className="h-3 w-3" /> {w.wind} km/h
        </span>
      </div>
      {editing && (
        <>
          {form}
          <button onClick={onLocate} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-fg">
            <LocateFixed className="h-3 w-3" /> Use my location instead
          </button>
        </>
      )}
    </Card>
  )
}

function PickCard({ track, mood, label }: { track: Track; mood: string; label: string }) {
  const [busy, setBusy] = useState(false)
  const m = MOODS.find((x) => x.id === mood)
  const playMix = async () => {
    if (!m) return
    setBusy(true)
    try {
      const tracks = await moodTracks(m, 30)
      await usePlayer.getState().playTracks([track, ...tracks.filter((t) => t.id !== track.id)], 0, { name: `${label[0]!.toUpperCase()}${label.slice(1)} weather mix`, path: `/discover/${m.id}` })
    } catch (e) {
      toast({ title: 'Could not build the mix', description: errorMessage(e), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <p className="text-xs font-medium text-accent">For {label} weather</p>
      <div className="mt-3 flex items-center gap-4">
        <Artwork src={pickImage(track.album?.images, 300)} alt="" className="h-20 w-20 shrink-0 shadow-lg" rounded="rounded-[6px]" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-semibold">{track.name}</p>
          <p className="truncate text-sm text-muted">{artistNames(track.artists)}</p>
        </div>
        <PlayToggle tracks={[track]} ctx={{ name: `${label} weather pick` }} label={track.name} />
      </div>
      {m && (
        <button onClick={() => void playMix()} disabled={busy} className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-line-strong text-sm font-semibold transition-colors hover:border-accent hover:text-accent disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <m.icon className="h-4 w-4" />} Play a {label} weather mix
        </button>
      )}
    </Card>
  )
}
