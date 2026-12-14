import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { motion } from 'framer-motion'
import { Brain, Car, Coffee, Dumbbell, Flame, Heart, Moon, RefreshCw, Snowflake } from 'lucide-react'
import { useQuery } from '@/hooks/useQuery'
import { dedupeTracks, search, searchMany } from '@/lib/spotify/api'
import type { Playlist, Track } from '@/lib/spotify/types'
import { pickImage, shuffleArray } from '@/lib/utils'
import { usePlayer } from '@/store/player'
import { ActionRow, DetailHeader } from '@/components/ui/DetailHeader'
import { MediaCard, Shelf } from '@/components/ui/cards'
import { ErrorState, IconButton } from '@/components/ui/primitives'
import { TrackList } from '@/components/ui/TrackList'
import { playPlaylist } from './Home'

export interface Mood {
  id: string
  name: string
  description: string
  gradient: string
  icon: typeof Brain
  trackQueries: string[]
  playlistQuery: string
}

// Recommendations endpoints are deprecated, so moods are built from catalogue search with genre filters.
export const MOODS: Mood[] = [
  { id: 'focus', name: 'Focus', description: 'Calm, instrumental textures for deep work.', gradient: 'linear-gradient(135deg,#0f766e,#164e63)', icon: Brain, trackQueries: ['genre:"ambient"', 'genre:"lo-fi"', 'genre:"neo-classical"', 'genre:"post-rock"', 'instrumental focus'], playlistQuery: 'deep focus instrumental' },
  { id: 'relax', name: 'Relax', description: 'Unwind with soft, warm sounds.', gradient: 'linear-gradient(135deg,#7c3aed,#c026d3)', icon: Coffee, trackQueries: ['genre:"acoustic"', 'genre:"chill"', 'genre:"bossa nova"', 'genre:"soft rock"'], playlistQuery: 'relax unwind' },
  { id: 'energy', name: 'Energy', description: 'Big hooks and bright tempos.', gradient: 'linear-gradient(135deg,#f97316,#e11d48)', icon: Flame, trackQueries: ['genre:"dance pop"', 'genre:"electro house"', 'genre:"pop punk"', 'genre:"edm"'], playlistQuery: 'energy boost' },
  { id: 'late-night', name: 'Late Night', description: 'After-hours grooves and moody vibes.', gradient: 'linear-gradient(135deg,#1e1b4b,#4338ca)', icon: Moon, trackQueries: ['genre:"trip hop"', 'genre:"alternative r&b"', 'genre:"synthwave"', 'genre:"downtempo"'], playlistQuery: 'late night vibes' },
  { id: 'workout', name: 'Workout', description: 'High-BPM fuel for every rep.', gradient: 'linear-gradient(135deg,#dc2626,#7f1d1d)', icon: Dumbbell, trackQueries: ['genre:"hip hop"', 'genre:"drum and bass"', 'genre:"hard rock"', 'genre:"trap"'], playlistQuery: 'workout gym' },
  { id: 'driving', name: 'Driving', description: 'Open-road anthems.', gradient: 'linear-gradient(135deg,#0284c7,#0f172a)', icon: Car, trackQueries: ['genre:"classic rock"', 'genre:"indie rock"', 'genre:"heartland rock"', 'genre:"new wave"'], playlistQuery: 'road trip driving' },
  { id: 'romantic', name: 'Romantic', description: 'Tender songs for two.', gradient: 'linear-gradient(135deg,#db2777,#9f1239)', icon: Heart, trackQueries: ['genre:"r&b"', 'genre:"soul"', 'genre:"vocal jazz"', 'love songs'], playlistQuery: 'romantic love songs' },
  { id: 'chill', name: 'Chill', description: 'Laid-back, effortless listening.', gradient: 'linear-gradient(135deg,#059669,#0e7490)', icon: Snowflake, trackQueries: ['genre:"chillwave"', 'genre:"indie pop"', 'genre:"bedroom pop"', 'genre:"chillhop"'], playlistQuery: 'chill vibes' },
]

export async function moodTracks(mood: Mood, limit = 40): Promise<Track[]> {
  const pages = mood.trackQueries.flatMap((q) => [q, `${q} year:2015-2026`])
  const tracks = await searchMany<Track>(pages, (r) => r.tracks?.items, 'track')
  if (!tracks.length) throw new Error('Spotify returned no tracks for this mood right now.')
  return shuffleArray(dedupeTracks(tracks)).slice(0, limit)
}

export function DiscoverPage() {
  return (
    <div className="px-4 pt-20 md:px-8">
      <h1 className="font-display text-4xl font-semibold md:text-5xl">Discover</h1>
      <p className="mt-1 text-sm text-muted">Pick a mood. Sonora builds a fresh mix from the Spotify catalogue each time.</p>
      <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.05 } } }} className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {MOODS.map((m) => (
          <motion.div key={m.id} variants={{ hidden: { opacity: 0, y: 16, scale: 0.97 }, show: { opacity: 1, y: 0, scale: 1 } }}>
            <Link to={`/discover/${m.id}`} className="group relative block aspect-[4/3] overflow-hidden rounded-[6px] p-5 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.6)]" style={{ background: m.gradient }}>
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgb(255_255_255/0.25),transparent_60%)] opacity-60 transition-opacity group-hover:opacity-100" />
              <h2 className="relative font-display text-3xl font-semibold italic text-white">{m.name}</h2>
              <p className="relative mt-1 max-w-[80%] text-xs text-white/75">{m.description}</p>
              <m.icon className="absolute -bottom-4 -right-4 h-28 w-28 rotate-12 text-white/20 transition-transform duration-700 group-hover:-rotate-6 group-hover:scale-110" strokeWidth={1.5} />
            </Link>
          </motion.div>
        ))}
      </motion.div>
    </div>
  )
}

export function MoodPage() {
  const { mood: id } = useParams()
  const mood = MOODS.find((m) => m.id === id) ?? MOODS[0]!
  const [nonce, setNonce] = useState(0)
  const tracks = useQuery(() => moodTracks(mood), [mood.id, nonce])
  const playlists = useQuery(() => search(mood.playlistQuery, ['playlist']).then((r) => (r.playlists?.items ?? []).filter((p): p is Playlist => Boolean(p))), [mood.id])
  const list = useMemo(() => tracks.data ?? [], [tracks.data])
  const path = `/discover/${mood.id}`
  const play = (i = 0, shuffle = false) => {
    if (shuffle && !usePlayer.getState().shuffle) usePlayer.getState().toggleShuffle()
    void usePlayer.getState().playTracks(list, i, { name: `${mood.name} mix`, path })
  }
  return (
    <div>
      <DetailHeader kind="Mood mix" contextPath={path} title={mood.name} description={mood.description} gradient={`${mood.gradient.replace('135deg', '180deg')}`} icon={<mood.icon className="h-24 w-24 text-white/90" strokeWidth={1.25} />} meta={<span>{list.length ? `${list.length} songs · refreshed just now` : 'Building your mix…'}</span>} />
      <ActionRow onPlay={() => play()} onShuffle={() => play(Math.floor(Math.random() * list.length), true)} contextPath={path} disabled={!list.length}>
        <IconButton label="Refresh mix" onClick={() => setNonce((n) => n + 1)}>
          <RefreshCw className="h-5 w-5" />
        </IconButton>
      </ActionRow>
      <div className="px-3 md:px-5">
        {tracks.error ? <ErrorState message={tracks.error} onRetry={tracks.reload} /> : <TrackList tracks={list} loading={tracks.loading} onPlay={(i) => play(i)} />}
        {!playlists.error && (playlists.loading || (playlists.data?.length ?? 0) > 0) && (
          <div className="mt-10">
            <Shelf title={`${mood.name} playlists`} subtitle="Community playlists from Spotify search" loading={playlists.loading}>
              {playlists.data?.map((p) => <MediaCard key={p.id} to={`/playlist/${p.id}`} image={pickImage(p.images)} title={p.name} subtitle={`By ${p.owner.display_name}`} onPlay={() => void playPlaylist(p)} contextKey={`/playlist/${p.id}`} />)}
            </Shelf>
          </div>
        )}
      </div>
    </div>
  )
}
