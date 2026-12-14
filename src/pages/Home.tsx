import { useEffect, useMemo } from 'react'
import { useRecs } from '@/store/recs'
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
import { MediaCard, Shelf } from '@/components/ui/cards'
import { Artwork, Badge, ErrorState, Skeleton } from '@/components/ui/primitives'
import { errorMessage } from '@/lib/spotify/client'
import { toast } from '@/store/ui'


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
      <header className="px-3 pt-8 md:pt-12">
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm text-muted">
          {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
        </motion.p>
        <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="mt-1 font-display text-5xl font-semibold md:text-7xl 3xl:text-8xl" style={{ lineHeight: 1, letterSpacing: '-0.035em' }}>
          {greeting()},{' '}
          <span className="italic text-accent">{name ?? 'friend'}.</span>
        </motion.h1>
      </header>

      <div className="mt-10 grid gap-10 px-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-center lg:gap-14 3xl:grid-cols-[auto_minmax(0,1fr)] 3xl:gap-28">
        {featured ? (
          <FeaturedSleeve
            track={featured}
            onPlay={() => void usePlayer.getState().playTracks(recentTracks.length ? recentTracks : (topTracks.data?.items ?? []), 0, { name: 'Recently played', path: '/recent' })}
          />
        ) : (
          <Skeleton className="h-64 rounded-[6px]" />
        )}
        <PlaylistIndex playlists={playlists.data?.items ?? []} loading={playlists.loading} />
      </div>

      <div className="mt-14">
        {recent.error ? (
          <SectionError title="Recently played" message={recent.error} onRetry={recent.reload} />
        ) : (
          <Shelf title="Recently played" loading={recent.loading} action={{ label: 'Show all', to: '/recent' }}>
            {recentTracks.slice(0, 16).map((t, i) => (
              <MediaCard key={t.id} to={`/album/${t.album.id}`} image={pickImage(t.album.images)} title={t.name} subtitle={artistNames(t.artists)} onPlay={() => void usePlayer.getState().playTracks(recentTracks, i, { name: 'Recently played', path: '/recent' })} />
            ))}
          </Shelf>
        )}

        <PickedForYou />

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
      <h2 className="mb-3 font-display text-2xl font-semibold">{title}</h2>
      <ErrorState message={message} onRetry={onRetry} />
    </section>
  )
}

function PlaylistIndex({ playlists, loading }: { playlists: { id: string; name: string; images: { url: string }[] | null; owner: { display_name: string | null } }[]; loading: boolean }) {
  const ctxPath = usePlayer((s) => s.context?.path)
  return (
    <section aria-label="Your playlists">
      <div className="rule-heading mb-2">
        <h2 className="font-display text-xl font-semibold">Your playlists</h2>
        <Link to="/library" className="order-last text-xs font-semibold text-muted hover:text-accent">
          All →
        </Link>
      </div>
      <ol className="3xl:grid 3xl:grid-cols-2 3xl:gap-x-12">
        <li>
          <Link to="/liked" className="group flex items-center gap-4 border-b border-line py-2.5">
            <span className="w-6 font-display text-sm italic text-subtle">00</span>
            <span className="flex h-10 w-10 items-center justify-center rounded-[3px] bg-accent text-white">
              <Heart className="h-4 w-4" fill="currentColor" />
            </span>
            <span className="flex-1 truncate font-display text-[17px] font-semibold transition-colors group-hover:text-accent">Liked Songs</span>
          </Link>
        </li>
        {loading && Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="my-2 h-10" />)}
        {playlists.slice(0, 11).map((p, i) => (
          <motion.li key={p.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }} className={i >= 6 ? 'hidden 3xl:block' : undefined}>
            <Link to={`/playlist/${p.id}`} className="group flex items-center gap-4 border-b border-line py-2.5">
              <span className="w-6 font-display text-sm italic text-subtle">{String(i + 1).padStart(2, '0')}</span>
              <Artwork src={pickImage(p.images, 64)} alt="" className="h-10 w-10 shrink-0" rounded="rounded-[3px]" />
              <span className={`flex-1 truncate font-display text-[17px] font-semibold transition-colors group-hover:text-accent ${ctxPath === `/playlist/${p.id}` ? 'text-accent' : ''}`}>{p.name}</span>
              <button
                aria-label={`Play ${p.name}`}
                onClick={(e) => {
                  e.preventDefault()
                  void playPlaylist(p)
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted opacity-0 transition-all hover:border-accent hover:text-accent group-hover:opacity-100 focus-visible:opacity-100"
              >
                <Play className="ml-0.5 h-3.5 w-3.5" fill="currentColor" />
              </button>
            </Link>
          </motion.li>
        ))}
      </ol>
    </section>
  )
}

function FeaturedSleeve({ track, onPlay }: { track: Track; onPlay: () => void }) {
  const art = pickImage(track.album.images, 640)
  const palette = usePalette(art)
  const playingHere = usePlayer((s) => s.context?.path === '/recent')
  const isPlaying = usePlayer((s) => s.isPlaying)
  return (
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="relative flex flex-col gap-8 sm:flex-row sm:items-center">
      <Link to={`/album/${track.album.id}`} className="group relative block w-56 shrink-0 self-center sm:mr-28 sm:w-64 sm:self-auto 3xl:mr-36 3xl:w-80 4xl:w-96">
        <div
          className={`vinyl absolute inset-y-[4%] left-0 aspect-square translate-x-[42%] transition-transform duration-700 group-hover:translate-x-[54%] ${playingHere && isPlaying ? 'spin' : ''}`}
          style={{ ['--label' as string]: palette.primary }}
          aria-hidden
        />
        <Artwork src={art} alt={track.album.name} priority className="relative aspect-square w-full shadow-[0_30px_60px_-24px_rgb(0_0_0/0.85)]" rounded="rounded-[4px]" />
      </Link>
      <div className="min-w-0 text-center sm:text-left">
        <p className="text-sm font-medium text-accent">Jump back in</p>
        <h2 className="mt-1 font-display text-4xl font-semibold md:text-5xl" style={{ lineHeight: 1.02, letterSpacing: '-0.03em' }}>
          {track.album.name}
        </h2>
        <p className="mt-2 text-muted">
          {artistNames(track.album.artists)} · <span className="font-display italic">last played “{track.name}”</span>
        </p>
        <button onClick={onPlay} className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-accent pl-4 pr-5 text-sm font-semibold text-white shadow-[0_10px_28px_-10px_var(--accent)] transition-transform hover:scale-[1.03] active:scale-95">
          <Play className="h-4 w-4" fill="currentColor" /> Resume listening
        </button>
      </div>
    </motion.section>
  )
}

function PickedForYou() {
  const fresh = useRecs((s) => s.fresh)
  const status = useRecs((s) => s.status)
  const load = useRecs((s) => s.load)
  useEffect(() => void load(), [load])
  if (status === 'error' || (status === 'ready' && !fresh.length)) return null
  const tracks = fresh.map((r) => r.track)
  return (
    <Shelf title="Picked for you" subtitle="New to you, chosen from playlists that share your favourite artists" loading={status !== 'ready' && !fresh.length} action={{ label: 'See all', to: '/for-you' }} badge={<Badge tone="local">For you</Badge>}>
      {fresh.slice(0, 14).map((r, i) => (
        <MediaCard key={r.track.id} to={`/album/${r.track.album.id}`} image={pickImage(r.track.album.images)} title={r.track.name} subtitle={<span title={r.reason}>{artistNames(r.track.artists)}</span>} onPlay={() => void usePlayer.getState().playTracks(tracks, i, { name: 'Fresh finds', path: '/for-you' })} />
      ))}
    </Shelf>
  )
}
