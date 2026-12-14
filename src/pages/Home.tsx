import { useMemo } from 'react'
import { Link } from 'react-router'
import { motion } from 'framer-motion'
import { Heart, Play } from 'lucide-react'
import { useQuery } from '@/hooks/useQuery'
import * as api from '@/lib/spotify/api'
import type { SimplifiedAlbum, Track } from '@/lib/spotify/types'
import { artistNames, greeting, pickImage, stripHtml } from '@/lib/utils'
import { useAuth } from '@/store/auth'
import { usePlayer } from '@/store/player'
import { usePalette } from '@/hooks/misc'
import { MediaCard, PlayFab, Shelf } from '@/components/ui/cards'
import { Artwork, Badge, ErrorState, Skeleton } from '@/components/ui/primitives'
import { errorMessage } from '@/lib/spotify/client'
import { toast } from '@/store/ui'

const stagger = { show: { transition: { staggerChildren: 0.04 } } }
const fadeUp = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }

export async function playAlbum(album: { id: string; name: string }) {
  try {
    const full = await api.getAlbum(album.id)
    await usePlayer.getState().playTracks(api.withAlbum(full.tracks.items, full), 0, { name: full.name, path: `/album/${full.id}` })
  } catch (e) {
    toast({ title: 'Could not play album', description: errorMessage(e), tone: 'error' })
  }
}
export async function playPlaylist(p: { id: string; name: string }) {
  try {
    const page = await api.getPlaylistItems(p.id, 0, 100)
    const tracks = page.items.map(api.entryTrack).filter((t): t is Track => Boolean(t))
    if (!tracks.length) return toast({ title: 'This playlist is empty or not readable', tone: 'error' })
    await usePlayer.getState().playTracks(tracks, 0, { name: p.name, path: `/playlist/${p.id}` })
  } catch (e) {
    toast({ title: 'Could not play playlist', description: errorMessage(e), tone: 'error' })
  }
}
export async function playArtist(a: { id: string; name: string }) {
  try {
    const tracks = await api.getArtistTracks(a)
    await usePlayer.getState().playTracks(tracks, 0, { name: a.name, path: `/artist/${a.id}` })
  } catch (e) {
    toast({ title: 'Could not play artist', description: errorMessage(e), tone: 'error' })
  }
}

export function HomePage() {
  const user = useAuth((s) => s.user)
  const recent = useQuery(() => api.getRecentlyPlayed(50), [])
  const playlists = useQuery(() => api.getMyPlaylists(0, 20), [])
  const topArtists = useQuery(() => api.getTopArtists('short_term', 20), [])
  const topTracks = useQuery(() => api.getTopTracks('short_term', 10), [])
  const newReleases = useQuery(api.getNewReleases, [])
  const topAlbums = useQuery(async () => {
    const artists = (await api.getTopArtists('medium_term', 6)).items
    const settled = await Promise.allSettled(artists.map((a) => api.getArtistAlbums(a.id, 'album', 4)))
    const out: SimplifiedAlbum[] = []
    settled.forEach((s) => s.status === 'fulfilled' && out.push(...s.value.items.slice(0, 3)))
    return out
  }, [])
  const topGenre = topArtists.data?.items.flatMap((a) => a.genres ?? [])[0]
  const genrePlaylists = useQuery(topGenre ? () => api.search(topGenre, ['playlist']).then((r) => r.playlists?.items.filter((p) => p !== null) ?? []) : null, [topGenre])

  const recentTracks = useMemo(() => api.dedupeTracks(recent.data?.items.map((i) => i.track) ?? []), [recent.data])
  const recentArtists = useMemo(() => {
    const top = new Set(topArtists.data?.items.map((a) => a.id))
    const seen = new Map<string, { id: string; name: string }>()
    recentTracks.forEach((t) => t.artists.forEach((a) => !top.has(a.id) && !seen.has(a.id) && seen.set(a.id, a)))
    return [...seen.values()].slice(0, 12)
  }, [recentTracks, topArtists.data])

  const featured = recentTracks[0] ?? topTracks.data?.items[0]
  const name = user?.display_name?.split(' ')[0]

  return (
    <div className="px-3 pt-16 md:px-5">
      <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="px-3 pt-4 text-3xl font-extrabold tracking-tight md:text-4xl">
        {greeting()}
        {name ? `, ${name}` : ''}
      </motion.h1>

      {/* Quick-access grid */}
      <motion.div variants={stagger} initial="hidden" animate="show" className="mt-5 grid grid-cols-2 gap-2 px-3 lg:grid-cols-4">
        <motion.div variants={fadeUp}>
          <QuickTile to="/liked" title="Liked Songs" icon={<Heart className="h-5 w-5 text-white" fill="currentColor" />} />
        </motion.div>
        {playlists.loading && Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
        {playlists.data?.items.slice(0, 7).map((p) => (
          <motion.div key={p.id} variants={fadeUp}>
            <QuickTile to={`/playlist/${p.id}`} title={p.name} image={pickImage(p.images, 128)} onPlay={() => void playPlaylist(p)} contextPath={`/playlist/${p.id}`} />
          </motion.div>
        ))}
      </motion.div>

      {featured && <FeaturedBanner track={featured} onPlay={() => void usePlayer.getState().playTracks(recentTracks.length ? recentTracks : (topTracks.data?.items ?? []), 0, { name: 'Recently played', path: '/recent' })} />}

      <div className="mt-8">
        {recent.error ? (
          <SectionError title="Recently played" message={recent.error} onRetry={recent.reload} />
        ) : (
          <Shelf title="Recently played" loading={recent.loading} action={{ label: 'Show all', to: '/recent' }}>
            {recentTracks.slice(0, 16).map((t, i) => (
              <MediaCard key={t.id} to={`/album/${t.album.id}`} image={pickImage(t.album.images)} title={t.name} subtitle={artistNames(t.artists)} onPlay={() => void usePlayer.getState().playTracks(recentTracks, i, { name: 'Recently played', path: '/recent' })} />
            ))}
          </Shelf>
        )}

        {playlists.error ? (
          <SectionError title="Your playlists" message={playlists.error} onRetry={playlists.reload} />
        ) : (
          <Shelf title="Made for your listening" subtitle="Playlists from your library" loading={playlists.loading} action={{ label: 'Show all', to: '/library' }}>
            {playlists.data?.items.map((p) => (
              <MediaCard key={p.id} to={`/playlist/${p.id}`} image={pickImage(p.images)} title={p.name} subtitle={stripHtml(p.description) || `By ${p.owner.display_name}`} onPlay={() => void playPlaylist(p)} contextKey={`/playlist/${p.id}`} />
            ))}
          </Shelf>
        )}

        {topArtists.error ? (
          <SectionError title="Your top artists" message={topArtists.error} onRetry={topArtists.reload} />
        ) : (
          <Shelf title="Your top artists" subtitle="Based on your last 4 weeks" loading={topArtists.loading} round badge={<Badge tone="spotify">Spotify</Badge>}>
            {topArtists.data?.items.map((a) => (
              <MediaCard key={a.id} to={`/artist/${a.id}`} image={pickImage(a.images)} title={a.name} subtitle="Artist" round onPlay={() => void playArtist(a)} contextKey={`/artist/${a.id}`} />
            ))}
          </Shelf>
        )}

        {newReleases.error ? (
          <SectionError title="New releases" message={`${newReleases.error} Spotify limits new-release data for apps in the Personal tier.`} onRetry={newReleases.reload} />
        ) : (
          (newReleases.loading || (newReleases.data?.length ?? 0) > 0) && (
            <Shelf title="New releases" subtitle="Fresh albums and singles from the past two weeks" loading={newReleases.loading}>
              {newReleases.data?.map((a) => (
                <MediaCard key={a.id} to={`/album/${a.id}`} image={pickImage(a.images)} title={a.name} subtitle={artistNames(a.artists)} onPlay={() => void playAlbum(a)} contextKey={`/album/${a.id}`} />
              ))}
            </Shelf>
          )
        )}

        {!topAlbums.error && (topAlbums.loading || (topAlbums.data?.length ?? 0) > 0) && (
          <Shelf title="Popular with you" subtitle="Albums from artists you play most" loading={topAlbums.loading}>
            {topAlbums.data?.map((a) => (
              <MediaCard key={a.id} to={`/album/${a.id}`} image={pickImage(a.images)} title={a.name} subtitle={`${a.release_date?.slice(0, 4) ?? ''} · ${artistNames(a.artists)}`} onPlay={() => void playAlbum(a)} contextKey={`/album/${a.id}`} />
            ))}
          </Shelf>
        )}

        {recentArtists.length > 0 && (
          <Shelf title="Artists to revisit" subtitle="From your recent listening, beyond your usual top artists" round>
            {recentArtists.map((a) => (
              <MediaCard key={a.id} to={`/artist/${a.id}`} title={a.name} subtitle="Artist" round onPlay={() => void playArtist(a)} contextKey={`/artist/${a.id}`} />
            ))}
          </Shelf>
        )}

        {topGenre && !genrePlaylists.error && (genrePlaylists.loading || (genrePlaylists.data?.length ?? 0) > 0) && (
          <Shelf title={`Because you like ${topGenre}`} subtitle="Playlists matching your favourite genre" loading={genrePlaylists.loading}>
            {genrePlaylists.data?.map((p) => (
              <MediaCard key={p.id} to={`/playlist/${p.id}`} image={pickImage(p.images)} title={p.name} subtitle={`By ${p.owner.display_name ?? 'Spotify'}`} onPlay={() => void playPlaylist(p)} contextKey={`/playlist/${p.id}`} />
            ))}
          </Shelf>
        )}

        {topTracks.data && topTracks.data.items.length > 0 && (
          <Shelf title="On repeat" subtitle="Your most-played songs lately" badge={<Badge tone="spotify">Spotify</Badge>}>
            {topTracks.data.items.map((t, i) => (
              <MediaCard key={t.id} to={`/album/${t.album.id}`} image={pickImage(t.album.images)} title={t.name} subtitle={artistNames(t.artists)} onPlay={() => void usePlayer.getState().playTracks(topTracks.data!.items, i, { name: 'On repeat', path: '/stats' })} />
            ))}
          </Shelf>
        )}
      </div>
    </div>
  )
}

function SectionError({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return (
    <section className="mb-8 px-3">
      <h2 className="mb-3 text-xl font-bold tracking-tight">{title}</h2>
      <ErrorState message={message} onRetry={onRetry} />
    </section>
  )
}

function QuickTile({ to, title, image, icon, onPlay, contextPath }: { to: string; title: string; image?: string; icon?: React.ReactNode; onPlay?: () => void; contextPath?: string }) {
  const active = usePlayer((s) => Boolean(contextPath) && s.context?.path === contextPath)
  const isPlaying = usePlayer((s) => s.isPlaying)
  return (
    <Link to={to} className="group relative flex h-14 items-center gap-3 overflow-hidden rounded-xl bg-surface-2/70 pr-3 transition-all duration-300 hover:bg-surface-3">
      {icon ? <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-400">{icon}</div> : <Artwork src={image} alt="" className="h-14 w-14 shrink-0" rounded="rounded-none" />}
      <span className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold">{title}</span>
      {onPlay && <PlayFab className="hidden h-9 w-9 opacity-0 shadow-md transition-opacity group-hover:opacity-100 md:flex" playing={active && isPlaying} onClick={() => (active ? void usePlayer.getState().togglePlay() : onPlay())} />}
    </Link>
  )
}

function FeaturedBanner({ track, onPlay }: { track: Track; onPlay: () => void }) {
  const art = pickImage(track.album.images, 640)
  const palette = usePalette(art)
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="mx-3 mt-8">
      <Link to={`/album/${track.album.id}`} className="group relative flex min-h-[220px] items-end overflow-hidden rounded-3xl p-6 md:p-8" style={{ background: `linear-gradient(120deg, ${palette.dark}, ${palette.primary})` }}>
        {art && <img src={art} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl transition-transform duration-[1.5s] group-hover:scale-125" aria-hidden />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
        <motion.div whileHover={{ rotate: -2, scale: 1.03 }} className="absolute right-6 top-1/2 hidden -translate-y-1/2 md:block">
          <Artwork src={art} alt="" priority className="h-44 w-44 shadow-[0_30px_70px_-15px_rgb(0_0_0/0.8)] lg:h-52 lg:w-52" rounded="rounded-2xl" />
        </motion.div>
        <div className="relative max-w-xl text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">Jump back in</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight md:text-5xl">{track.album.name}</h2>
          <p className="mt-1 text-sm text-white/75">
            {artistNames(track.album.artists)} · last played “{track.name}”
          </p>
          <button
            onClick={(e) => {
              e.preventDefault()
              onPlay()
            }}
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-black transition-transform hover:scale-105 active:scale-95"
          >
            <Play className="h-4 w-4" fill="currentColor" /> Resume listening
          </button>
        </div>
      </Link>
    </motion.div>
  )
}
