import { useEffect, useMemo } from 'react'
import { useRecs } from '@/store/recs'
import { useQuery } from '@/hooks/useQuery'
import * as api from '@/lib/spotify/api'
import type { SimplifiedAlbum, Track } from '@/lib/spotify/types'
import { artistNames, pickImage, stripHtml } from '@/lib/utils'
import { usePlayer } from '@/store/player'
import { MediaCard, Shelf } from '@/components/ui/cards'
import { Briefing } from '@/components/home/Briefing'
import { AskBar } from '@/components/home/AskBar'
import { Badge, ErrorState } from '@/components/ui/primitives'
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


  return (
    <div className="px-3 pt-16 md:px-5">
      <Briefing />
      <div className="mt-14 md:mt-16">
        <AskBar />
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
