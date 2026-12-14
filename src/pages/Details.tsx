import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Heart, Loader2, Pencil, Trash2, UserCheck, UserPlus } from 'lucide-react'
import { useInView } from '@/hooks/misc'
import { useQuery, usePaged } from '@/hooks/useQuery'
import * as api from '@/lib/spotify/api'
import { errorMessage } from '@/lib/spotify/client'
import type { Track } from '@/lib/spotify/types'
import { artistNames, formatDuration, pickImage, stripHtml } from '@/lib/utils'
import { usePlayer } from '@/store/player'
import { useAuth } from '@/store/auth'
import { useLibrary } from '@/store/library'
import { toast } from '@/store/ui'
import { ActionRow, DetailHeader, Dot } from '@/components/ui/DetailHeader'
import { MediaCard, Shelf } from '@/components/ui/cards'
import { Button, EmptyState, ErrorState, IconButton, Segmented, Toggle } from '@/components/ui/primitives'
import { TrackList } from '@/components/ui/TrackList'
import { Modal } from '@/components/ui/overlays'
import { playAlbum } from './Home'

function SaveButton({ uri, label }: { uri: string; label: string }) {
  const saved = useLibrary((s) => s.saved[uri])
  const ensure = useLibrary((s) => s.ensure)
  const toggle = useLibrary((s) => s.toggle)
  useEffect(() => ensure([uri]), [uri, ensure])
  return (
    <IconButton label={saved ? 'Remove from Your Library' : 'Save to Your Library'} onClick={() => void toggle(uri, label)} className={saved ? 'text-accent hover:text-accent' : ''} size="lg">
      <Heart className="h-6 w-6" fill={saved ? 'currentColor' : 'none'} />
    </IconButton>
  )
}

function shufflePlay(tracks: Track[], ctx: { name: string; path: string }) {
  const p = usePlayer.getState()
  if (!p.shuffle) p.toggleShuffle()
  void p.playTracks(tracks, Math.floor(Math.random() * tracks.length), ctx)
}

// ---------------- Playlist ----------------
export function PlaylistPage() {
  const { id = '' } = useParams()
  const user = useAuth((s) => s.user)
  const meta = useQuery(() => api.getPlaylist(id), [id])
  const items = usePaged((o) => api.getPlaylistItems(id, o), [id])
  const [editing, setEditing] = useState(false)
  const entries = useMemo(() => items.items.map((e) => ({ t: api.entryTrack(e), at: e.added_at })).filter((x): x is { t: Track; at: string | null } => Boolean(x.t)), [items.items])
  const tracks = useMemo(() => entries.map((e) => e.t), [entries])
  const p = meta.data
  const owned = Boolean(p && user && (p.owner.id === user.id || p.collaborative))
  const ctx = { name: p?.name ?? 'Playlist', path: `/playlist/${id}` }
  const totalMs = tracks.reduce((s, t) => s + t.duration_ms, 0)
  const loadMoreRef = useInView<HTMLDivElement>(items.loadMore, items.hasMore && !items.loading)

  if (meta.error) return <div className="px-6 pt-24"><ErrorState message={meta.error} onRetry={meta.reload} /></div>

  return (
    <div>
      <DetailHeader
        loading={meta.loading}
        image={pickImage(p?.images, 640)}
        kind={p?.public === false ? 'Private playlist' : 'Playlist'}
        contextPath={`/playlist/${id}`}
        title={p?.name ?? ''}
        description={stripHtml(p?.description)}
        meta={p && <><span className="font-semibold">{p.owner.display_name}</span><Dot />{api.playlistTotal(p)} songs{tracks.length > 0 && <><Dot /><span className="text-fg/60">{formatDuration(totalMs)}{items.hasMore ? '+' : ''}</span></>}</>}
      />
      <ActionRow onPlay={() => void usePlayer.getState().playTracks(tracks, 0, ctx)} onShuffle={() => shufflePlay(tracks, ctx)} contextPath={ctx.path} disabled={!tracks.length}>
        {p && !owned && <SaveButton uri={p.uri} label={p.name} />}
        {owned && (
          <IconButton label="Edit details" onClick={() => setEditing(true)} size="lg">
            <Pencil className="h-5 w-5" />
          </IconButton>
        )}
      </ActionRow>
      <div className="px-3 md:px-5">
        {items.error && !tracks.length ? (
          <ErrorState message={`${items.error} Spotify only lets Personal-tier apps read the contents of playlists you own, collaborate on, or that are public user playlists.`} onRetry={items.reset} />
        ) : !items.loading && !tracks.length ? (
          <EmptyState title="This playlist is empty" description={owned ? 'Find songs with search and add them from the track menu.' : undefined} action={owned ? <Link to="/search"><Button variant="secondary">Find songs</Button></Link> : undefined} />
        ) : (
          <TrackList
            tracks={tracks}
            addedAt={entries.map((e) => e.at)}
            loading={items.loading}
            onPlay={(i) => void usePlayer.getState().playTracks(tracks, i, ctx)}
            extraMenu={(t) =>
              owned
                ? [
                    {
                      label: 'Remove from this playlist',
                      icon: <Trash2 />,
                      danger: true,
                      onSelect: async () => {
                        try {
                          await api.removeFromPlaylist(id, [t.uri], p?.snapshot_id)
                          items.setItems((prev) => prev.filter((e) => api.entryTrack(e)?.uri !== t.uri))
                          toast({ title: 'Removed from playlist', description: t.name, tone: 'success' })
                        } catch (e) {
                          toast({ title: 'Could not remove song', description: errorMessage(e), tone: 'error' })
                        }
                      },
                    },
                  ]
                : []
            }
            footer={<div ref={loadMoreRef} className="h-10" />}
          />
        )}
      </div>
      {p && <EditPlaylist open={editing} onClose={() => setEditing(false)} playlist={p} onSaved={meta.reload} />}
    </div>
  )
}

function EditPlaylist({ open, onClose, playlist, onSaved }: { open: boolean; onClose: () => void; playlist: NonNullable<Awaited<ReturnType<typeof api.getPlaylist>>>; onSaved: () => void }) {
  const [name, setName] = useState(playlist.name)
  const [desc, setDesc] = useState(stripHtml(playlist.description))
  const [pub, setPub] = useState(Boolean(playlist.public))
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) {
      setName(playlist.name)
      setDesc(stripHtml(playlist.description))
      setPub(Boolean(playlist.public))
    }
  }, [open, playlist])
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api.updatePlaylistDetails(playlist.id, { name, description: desc, public: pub })
      toast({ title: 'Playlist updated', tone: 'success' })
      onSaved()
      onClose()
    } catch (err) {
      toast({ title: 'Could not update playlist', description: errorMessage(err), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Edit details">
      <form onSubmit={save} className="space-y-4">
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} aria-label="Name" className="h-11 w-full rounded-xl border border-line bg-surface-2 px-4 text-sm outline-none focus:border-accent" />
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} maxLength={300} aria-label="Description" placeholder="Description" className="w-full resize-none rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm outline-none focus:border-accent" />
        <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3">
          <span className="text-sm">Public</span>
          <Toggle checked={pub} onChange={setPub} label="Public" />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy || !name.trim()}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save</Button>
        </div>
      </form>
    </Modal>
  )
}

// ---------------- Album ----------------
export function AlbumPage() {
  const { id = '' } = useParams()
  const q = useQuery(async () => {
    const album = await api.getAlbum(id)
    const tracks = [...album.tracks.items]
    let next = album.tracks.next
    while (next && tracks.length < 500) {
      const page = await api.getAlbumTracks(id, tracks.length)
      tracks.push(...page.items)
      next = page.next
    }
    return { album, tracks: api.withAlbum(tracks, album) }
  }, [id])
  const a = q.data?.album
  const tracks = q.data?.tracks ?? []
  const ctx = { name: a?.name ?? 'Album', path: `/album/${id}` }
  const more = useQuery(a?.artists[0] ? () => api.getArtistAlbums(a.artists[0]!.id, 'album,single', 12).then((r) => r.items.filter((x) => x.id !== id)) : null, [a?.artists[0]?.id])
  if (q.error) return <div className="px-6 pt-24"><ErrorState message={q.error} onRetry={q.reload} /></div>
  return (
    <div>
      <DetailHeader
        loading={q.loading}
        image={pickImage(a?.images, 640)}
        kind={a?.album_type ?? 'Album'}
        contextPath={`/album/${id}`}
        title={a?.name ?? ''}
        meta={a && <>{a.artists.map((ar, i) => <span key={ar.id}>{i > 0 && ', '}<Link to={`/artist/${ar.id}`} className="font-semibold hover:underline">{ar.name}</Link></span>)}<Dot />{a.release_date?.slice(0, 4)}<Dot />{tracks.length} songs<Dot /><span className="text-fg/60">{formatDuration(tracks.reduce((s, t) => s + t.duration_ms, 0))}</span></>}
      />
      <ActionRow onPlay={() => void usePlayer.getState().playTracks(tracks, 0, ctx)} onShuffle={() => shufflePlay(tracks, ctx)} contextPath={ctx.path} disabled={!tracks.length}>
        {a && <SaveButton uri={a.uri} label={a.name} />}
      </ActionRow>
      <div className="px-3 md:px-5">
        <TrackList tracks={tracks} loading={q.loading} showAlbum={false} showArtwork={false} onPlay={(i) => void usePlayer.getState().playTracks(tracks, i, ctx)} />
        {a?.copyrights?.[0] && <p className="px-3 pt-6 text-[11px] text-subtle">{a.release_date && new Date(a.release_date).toLocaleDateString(undefined, { dateStyle: 'long' })}<br />{a.copyrights[0].text}</p>}
        {more.data && more.data.length > 0 && (
          <div className="mt-10">
            <Shelf title={`More by ${a?.artists[0]?.name}`}>
              {more.data.map((x) => <MediaCard key={x.id} to={`/album/${x.id}`} image={pickImage(x.images)} title={x.name} subtitle={`${x.release_date?.slice(0, 4)} · ${x.album_type}`} onPlay={() => void playAlbum(x)} contextKey={`/album/${x.id}`} />)}
            </Shelf>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------- Artist ----------------
export function ArtistPage() {
  const { id = '' } = useParams()
  const artist = useQuery(() => api.getArtist(id), [id])
  const a = artist.data
  const tracks = useQuery(a ? () => api.getArtistTracks(a) : null, [a?.id])
  const [group, setGroup] = useState<'album' | 'single' | 'appears_on'>('album')
  const albums = useQuery(() => api.getArtistAlbums(id, group, 20), [id, group])
  const [showAll, setShowAll] = useState(false)
  const followed = useLibrary((s) => (a ? s.saved[a.uri] : false))
  const ensure = useLibrary((s) => s.ensure)
  const toggle = useLibrary((s) => s.toggle)
  useEffect(() => a && ensure([a.uri]), [a, ensure])
  const list = tracks.data ?? []
  const ctx = { name: a?.name ?? 'Artist', path: `/artist/${id}` }

  if (artist.error) return <div className="px-6 pt-24"><ErrorState message={artist.error} onRetry={artist.reload} /></div>
  return (
    <div>
      <DetailHeader
        loading={artist.loading}
        image={pickImage(a?.images, 640)}
        round
        kind="Artist"
        title={a?.name ?? ''}
        meta={a && <>{a.followers ? <>{a.followers.total.toLocaleString()} followers</> : null}{a.genres?.length ? <>{a.followers && <Dot />}<span className="capitalize text-fg/70">{a.genres.slice(0, 3).join(', ')}</span></> : null}</>}
      />
      <ActionRow onPlay={() => void usePlayer.getState().playTracks(list, 0, ctx)} onShuffle={() => shufflePlay(list, ctx)} contextPath={ctx.path} disabled={!list.length}>
        {a && (
          <Button variant="secondary" onClick={() => void toggle(a.uri, a.name)} className="ml-2 h-9">
            {followed ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            {followed ? 'Following' : 'Follow'}
          </Button>
        )}
      </ActionRow>
      <div className="px-3 md:px-5">
        <h2 className="mb-2 px-3 text-xl font-bold">Popular</h2>
        {tracks.error ? (
          <ErrorState message={tracks.error} onRetry={tracks.reload} />
        ) : !tracks.loading && !list.length ? (
          <EmptyState title="No tracks found" />
        ) : (
          <>
            <TrackList tracks={showAll ? list : list.slice(0, 5)} loading={tracks.loading} onPlay={(i) => void usePlayer.getState().playTracks(list, i, ctx)} />
            {list.length > 5 && <button onClick={() => setShowAll((s) => !s)} className="px-3 py-3 text-sm font-semibold text-muted hover:text-fg">{showAll ? 'Show less' : 'See more'}</button>}
          </>
        )}
        <div className="mt-8">
          <div className="mb-2 flex flex-wrap items-center gap-4 px-3">
            <h2 className="text-xl font-bold">Discography</h2>
            <Segmented layoutId="disc" value={group} onChange={setGroup} options={[{ value: 'album', label: 'Albums' }, { value: 'single', label: 'Singles & EPs' }, { value: 'appears_on', label: 'Appears on' }]} />
          </div>
          {albums.error ? (
            <ErrorState message={albums.error} onRetry={albums.reload} />
          ) : (
            <Shelf title="" loading={albums.loading}>
              {albums.data?.items.map((x) => <MediaCard key={x.id} to={`/album/${x.id}`} image={pickImage(x.images)} title={x.name} subtitle={`${x.release_date?.slice(0, 4) ?? ''} · ${group === 'appears_on' ? artistNames(x.artists) : x.album_type}`} onPlay={() => void playAlbum(x)} contextKey={`/album/${x.id}`} />)}
            </Shelf>
          )}
          {!albums.loading && !albums.data?.items.length && !albums.error && <p className="px-3 text-sm text-muted">Nothing here.</p>}
        </div>
        <p className="px-3 pt-4 text-[11px] text-subtle">“Popular” is built from Spotify search, since the artist top-tracks endpoint isn't available to Personal-tier apps.</p>
      </div>
    </div>
  )
}
