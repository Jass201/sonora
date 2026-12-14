import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, History, Loader2, Save, Sparkles, Tags, Users, WandSparkles, Smile } from 'lucide-react'
import { useQuery } from '@/hooks/useQuery'
import * as api from '@/lib/spotify/api'
import { errorMessage } from '@/lib/spotify/client'
import type { Track } from '@/lib/spotify/types'
import { cn, pickImage, shuffleArray } from '@/lib/utils'
import { useHistory } from '@/store/history'
import { usePlayer } from '@/store/player'
import { useUI } from '@/store/ui'
import { Artwork, Button, EmptyState, ErrorState } from '@/components/ui/primitives'
import { TrackList } from '@/components/ui/TrackList'
import { MOODS, moodTracks } from './Discover'

type Source = 'artists' | 'recent' | 'genre' | 'history' | 'mood'

const SOURCES: { id: Source; label: string; desc: string; icon: typeof Users }[] = [
  { id: 'artists', label: 'Favourite artists', desc: 'Pick artists you love', icon: Users },
  { id: 'recent', label: 'Recently played', desc: 'Your last 50 plays', icon: History },
  { id: 'genre', label: 'Genres', desc: 'From your top genres', icon: Tags },
  { id: 'history', label: 'Listening history', desc: 'Most played in Sonora', icon: Sparkles },
  { id: 'mood', label: 'Mood', desc: 'Choose a vibe', icon: Smile },
]

export function SmartPlaylistsPage() {
  const [source, setSource] = useState<Source>('artists')
  const [picked, setPicked] = useState<string[]>([])
  const [size, setSize] = useState(30)
  const [result, setResult] = useState<Track[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const openCreate = useUI((s) => s.openCreatePlaylist)
  const entries = useHistory((s) => s.entries)
  const topArtists = useQuery(() => api.getTopArtists('medium_term', 30), [])

  const genres = useMemo(() => {
    const c = new Map<string, number>()
    topArtists.data?.items.forEach((a) => a.genres?.forEach((g) => c.set(g, (c.get(g) ?? 0) + 1)))
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([g]) => g)
  }, [topArtists.data])

  const toggle = (v: string) => setPicked((p) => (p.includes(v) ? p.filter((x) => x !== v) : source === 'mood' ? [v] : [...p, v].slice(-8)))
  const changeSource = (s: Source) => {
    setSource(s)
    setPicked([])
    setResult(null)
    setError(null)
  }

  const needsPick = source === 'artists' || source === 'genre' || source === 'mood'
  const name = useMemo(() => {
    if (source === 'artists') return `Mix: ${picked.map((id) => topArtists.data?.items.find((a) => a.id === id)?.name).filter(Boolean).slice(0, 3).join(', ')}`
    if (source === 'genre') return `${picked.slice(0, 3).join(' · ')} mix`
    if (source === 'mood') return `${MOODS.find((m) => m.id === picked[0])?.name ?? 'Mood'} mix`
    if (source === 'recent') return 'Recently played mix'
    return 'Your Sonora favourites'
  }, [source, picked, topArtists.data])

  const generate = async () => {
    setBusy(true)
    setError(null)
    try {
      let tracks: Track[] = []
      if (source === 'artists') {
        const artists = topArtists.data?.items.filter((a) => picked.includes(a.id)) ?? []
        const lists = await Promise.all(artists.map((a) => api.getArtistTracks(a, 2)))
        // interleave so every artist is represented
        for (let i = 0; tracks.length < size * 2 && lists.some((l) => l[i]); i++) lists.forEach((l) => l[i] && tracks.push(l[i]!))
      } else if (source === 'recent') {
        tracks = api.dedupeTracks((await api.getRecentlyPlayed(50)).items.map((i) => i.track))
      } else if (source === 'genre') {
        tracks = shuffleArray(await api.searchMany<Track>(picked.flatMap((g) => [`genre:"${g}"`, `genre:"${g}" year:2018-2026`]), (r) => r.tracks?.items, 'track'))
      } else if (source === 'mood') {
        const mood = MOODS.find((m) => m.id === picked[0])
        if (mood) tracks = await moodTracks(mood, size)
      } else {
        const counts = new Map<string, { n: number; uri: string }>()
        entries.forEach((e) => counts.set(e.trackId, { n: (counts.get(e.trackId)?.n ?? 0) + 1, uri: e.uri }))
        const top = [...counts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, size)
        if (!top.length) throw new Error('No local listening history yet — play some music in Sonora first.')
        // Rebuild Track objects from history entries
        tracks = top.map(([id]) => {
          const e = entries.findLast((x) => x.trackId === id)!
          return { id, uri: e.uri, name: e.name, type: 'track', duration_ms: e.durationMs, explicit: false, artists: e.artists.map((a) => ({ ...a, type: 'artist', uri: `spotify:artist:${a.id}` })), album: { id: e.albumId, name: e.albumName, uri: `spotify:album:${e.albumId}`, type: 'album', album_type: 'album', artists: [], images: e.image ? [{ url: e.image }] : [] } } as Track
        })
      }
      const final = api.dedupeTracks(tracks).slice(0, size)
      if (!final.length) throw new Error('No songs matched. Try different choices.')
      setResult(final)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="px-4 pt-20 md:px-8">
      <h1 className="flex items-center gap-3 text-3xl font-extrabold tracking-tight md:text-4xl">
        <WandSparkles className="h-8 w-8 text-accent" /> Smart playlists
      </h1>
      <p className="mt-1 text-sm text-muted">Generate a playlist from your taste, then play it or save it to Spotify.</p>

      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {SOURCES.map((s) => (
          <button key={s.id} onClick={() => changeSource(s.id)} className={cn('relative rounded-2xl border p-4 text-left transition-all', source === s.id ? 'border-accent/50 bg-accent/10' : 'border-line bg-surface/50 hover:bg-hover')}>
            <s.icon className={cn('h-5 w-5', source === s.id ? 'text-accent' : 'text-muted')} />
            <p className="mt-3 text-sm font-semibold">{s.label}</p>
            <p className="text-xs text-muted">{s.desc}</p>
            {source === s.id && <motion.span layoutId="src" className="absolute right-3 top-3 h-2 w-2 rounded-full bg-accent" />}
          </button>
        ))}
      </div>

      {needsPick && (
        <section className="mt-6">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-subtle">{source === 'artists' ? 'Choose up to 8 artists' : source === 'genre' ? 'Choose genres' : 'Choose a mood'}</h2>
          {topArtists.error && source !== 'mood' && <ErrorState message={topArtists.error} onRetry={topArtists.reload} />}
          {topArtists.loading && source !== 'mood' && <Loader2 className="h-5 w-5 animate-spin text-muted" />}
          <div className="flex flex-wrap gap-2">
            {source === 'artists' &&
              topArtists.data?.items.map((a) => (
                <Chip key={a.id} active={picked.includes(a.id)} onClick={() => toggle(a.id)}>
                  <Artwork src={pickImage(a.images, 64)} alt="" className="h-6 w-6" rounded="rounded-full" />
                  {a.name}
                </Chip>
              ))}
            {source === 'genre' && (genres.length ? genres.map((g) => <Chip key={g} active={picked.includes(g)} onClick={() => toggle(g)}><span className="capitalize">{g}</span></Chip>) : !topArtists.loading && <p className="text-sm text-muted">Spotify returned no genre data for your top artists.</p>)}
            {source === 'mood' && MOODS.map((m) => <Chip key={m.id} active={picked.includes(m.id)} onClick={() => toggle(m.id)}><m.icon className="h-4 w-4" />{m.name}</Chip>)}
          </div>
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-3 text-sm">
          <span className="text-muted">Songs</span>
          <input type="range" min={10} max={50} step={5} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-40 accent-[var(--accent)]" />
          <span className="w-6 tabular-nums">{size}</span>
        </label>
        <Button onClick={() => void generate()} disabled={busy || (needsPick && !picked.length)}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Generate
        </Button>
      </div>

      {error && <div className="mt-6"><ErrorState message={error} /></div>}

      {result && (
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{name}</h2>
              <p className="text-xs text-muted">{result.length} songs</p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => void usePlayer.getState().playTracks(result, 0, { name })}>
                <Check className="h-4 w-4" /> Play now
              </Button>
              <Button onClick={() => openCreate(result)}>
                <Save className="h-4 w-4" /> Save to Spotify
              </Button>
            </div>
          </div>
          <div className="-mx-3">
            <TrackList tracks={result} onPlay={(i) => void usePlayer.getState().playTracks(result, i, { name })} />
          </div>
        </motion.section>
      )}
      {!result && !busy && !error && <EmptyState icon={<WandSparkles className="h-6 w-6" />} title="Pick your ingredients" description="Choose a source above and press Generate." />}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={cn('inline-flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3.5 text-sm transition-all active:scale-95', active ? 'border-accent bg-accent/15 text-fg' : 'border-line bg-surface-2/60 text-fg/85 hover:bg-hover', '[&:not(:has(img))]:pl-3.5')}>
      {children}
    </button>
  )
}
