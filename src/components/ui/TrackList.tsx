import { memo, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { motion } from 'framer-motion'
import { Disc3, Heart, ListEnd, ListPlus, ListStart, MoreHorizontal, Pause, Play, Radio, User } from 'lucide-react'
import { startRadio } from '@/store/recs'
import type { Track } from '@/lib/spotify/types'
import { artistNames, cn, formatTime, pickImage, relativeDate } from '@/lib/utils'
import { usePlayer } from '@/store/player'
import { useLibrary } from '@/store/library'
import { useUI } from '@/store/ui'
import { Artwork, EqualizerIcon, Highlight, Skeleton } from './primitives'
import { Menu, type MenuItem } from './overlays'

export function LikeButton({ track, className, size = 'h-4 w-4' }: { track: Pick<Track, 'uri' | 'name'>; className?: string; size?: string }) {
  const liked = useLibrary((s) => s.saved[track.uri])
  const toggle = useLibrary((s) => s.toggle)
  const ensure = useLibrary((s) => s.ensure)
  useEffect(() => ensure([track.uri]), [track.uri, ensure])
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.8 }}
      aria-label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
      title={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
      aria-pressed={Boolean(liked)}
      onClick={(e) => {
        e.stopPropagation()
        void toggle(track.uri, track.name)
      }}
      className={cn('rounded-full p-1.5 transition-colors', liked ? 'text-accent' : 'text-muted hover:text-fg', className)}
    >
      <motion.span key={String(liked)} initial={{ scale: liked ? 0.5 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }} className="block">
        <Heart className={size} fill={liked ? 'currentColor' : 'none'} />
      </motion.span>
    </motion.button>
  )
}

export function useTrackMenu() {
  const navigate = useNavigate()
  const addToQueue = usePlayer((s) => s.addToQueue)
  const setAddToPlaylist = useUI((s) => s.setAddToPlaylist)
  const toggleLike = useLibrary((s) => s.toggle)
  const [menu, setMenu] = useState<{ anchor: { x: number; y: number }; items: MenuItem[] } | null>(null)

  const open = useCallback(
    (track: Track, anchor: { x: number; y: number }, extra: MenuItem[] = []) => {
      const liked = useLibrary.getState().saved[track.uri]
      setMenu({
        anchor,
        items: [
          { label: 'Start radio', icon: <Radio />, onSelect: () => void startRadio(track) },
          { label: 'Play next', icon: <ListStart />, onSelect: () => addToQueue([track], 'next'), divider: true },
          { label: 'Add to queue', icon: <ListEnd />, onSelect: () => addToQueue([track], 'last') },
          { label: 'Add to playlist…', icon: <ListPlus />, onSelect: () => setAddToPlaylist([track]) },
          { label: liked ? 'Remove from Liked Songs' : 'Save to Liked Songs', icon: <Heart />, onSelect: () => void toggleLike(track.uri, track.name) },
          ...(track.album?.id ? [{ label: 'Go to album', icon: <Disc3 />, onSelect: () => navigate(`/album/${track.album.id}`), divider: true }] : []),
          ...(track.artists[0] ? [{ label: 'Go to artist', icon: <User />, onSelect: () => navigate(`/artist/${track.artists[0]!.id}`) }] : []),
          ...extra.map((x, i) => (i === 0 ? { ...x, divider: true } : x)),
        ],
      })
    },
    [addToQueue, navigate, setAddToPlaylist, toggleLike],
  )
  const element = <Menu anchor={menu?.anchor ?? null} items={menu?.items ?? []} onClose={() => setMenu(null)} />
  return { open, element }
}

interface TrackListProps {
  tracks: Track[]
  onPlay: (index: number) => void
  showAlbum?: boolean
  showArtwork?: boolean
  addedAt?: (string | null)[]
  query?: string
  loading?: boolean
  extraMenu?: (track: Track, index: number) => MenuItem[]
  footer?: ReactNode
  numbered?: boolean
  /** Optional per-track note shown in place of the album, e.g. why it was recommended. */
  notes?: string[]
}

export function TrackList({ tracks, onPlay, showAlbum = true, showArtwork = true, addedAt, query = '', loading, extraMenu, footer, numbered = true, notes }: TrackListProps) {
  const currentId = usePlayer((s) => s.current?.track.id)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const ensure = useLibrary((s) => s.ensure)
  const menu = useTrackMenu()

  useEffect(() => ensure(tracks.map((t) => t.uri)), [tracks, ensure])

  const cols = cn('grid items-center gap-4 px-3', showAlbum ? 'grid-cols-[28px_minmax(0,1fr)_auto] md:grid-cols-[28px_minmax(0,4fr)_minmax(0,3fr)_auto]' : 'grid-cols-[28px_minmax(0,1fr)_auto]', addedAt && 'lg:grid-cols-[28px_minmax(0,4fr)_minmax(0,3fr)_minmax(0,2fr)_auto]')

  return (
    <div role="table" aria-label="Tracks" className="text-sm">
      <div role="row" className="sr-only">
        <span role="columnheader">Number</span>
        <span role="columnheader">Title</span>
        {showAlbum && <span role="columnheader">Album</span>}
        {addedAt && <span role="columnheader">Added</span>}
        <span role="columnheader">Duration</span>
      </div>
      {tracks.map((t, i) => (
        <TrackRow
          key={`${t.id}-${i}`}
          track={t}
          index={i}
          cols={cols}
          active={t.id === currentId}
          playing={t.id === currentId && isPlaying}
          showAlbum={showAlbum}
          showArtwork={showArtwork}
          addedAt={addedAt?.[i]}
          showAdded={Boolean(addedAt)}
          query={query}
          numbered={numbered}
          note={notes?.[i]}
          onPlay={onPlay}
          onMenu={(track, anchor) => menu.open(track, anchor, extraMenu?.(track, i))}
        />
      ))}
      {loading &&
        Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={cn(cols, 'h-[60px] border-b border-line')}>
            <Skeleton className="mx-auto h-3 w-4" />
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-md" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-2.5 w-1/3" />
              </div>
            </div>
          </div>
        ))}
      {footer}
      {menu.element}
    </div>
  )
}

const TrackRow = memo(function TrackRow({
  track,
  index,
  cols,
  active,
  playing,
  showAlbum,
  showArtwork,
  addedAt,
  showAdded,
  query,
  numbered,
  note,
  onPlay,
  onMenu,
}: {
  track: Track
  index: number
  cols: string
  active: boolean
  playing: boolean
  showAlbum: boolean
  showArtwork: boolean
  addedAt?: string | null
  showAdded: boolean
  query: string
  numbered: boolean
  note?: string
  onPlay: (i: number) => void
  onMenu: (t: Track, anchor: { x: number; y: number }) => void
}) {
  const togglePlay = usePlayer((s) => s.togglePlay)
  const unplayable = track.is_playable === false || track.is_local
  return (
    <div
      role="row"
      tabIndex={0}
      onDoubleClick={() => !unplayable && onPlay(index)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !unplayable) onPlay(index)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        onMenu(track, { x: e.clientX, y: e.clientY })
      }}
      style={{ contentVisibility: 'auto', containIntrinsicSize: '56px' }}
      className={cn(cols, 'group h-[60px] border-b border-line transition-colors duration-150 first-of-type:border-t hover:bg-hover focus-visible:bg-hover', active && 'bg-accent/[0.06]', unplayable && 'opacity-40')}
    >
      <div className="relative flex h-full items-center justify-center text-muted tabular-nums">
        <span className={cn('font-display text-base italic group-hover:opacity-0', active && 'text-accent')}>{active ? <EqualizerIcon playing={playing} /> : numbered ? String(index + 1).padStart(2, '0') : '·'}</span>
        <button
          aria-label={active && playing ? `Pause ${track.name}` : `Play ${track.name}`}
          onClick={() => (active ? void togglePlay() : !unplayable && onPlay(index))}
          className="absolute inset-0 flex items-center justify-center text-fg opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        >
          {active && playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
        </button>
      </div>
      <div className="flex min-w-0 items-center gap-3" onClick={(e) => e.detail === 1 && window.matchMedia('(pointer: coarse)').matches && !unplayable && onPlay(index)}>
        {showArtwork && <Artwork src={pickImage(track.album?.images, 64)} alt="" className="h-10 w-10 shrink-0" rounded="rounded-[3px]" />}
        <div className="min-w-0">
          <p className={cn('truncate font-display text-[15px] font-semibold', active ? 'text-accent' : 'text-fg')}>
            <Highlight text={track.name} query={query} />
          </p>
          <p className="flex min-w-0 items-center gap-1.5 truncate text-xs text-muted">
            {track.explicit && <span className="rounded-[3px] bg-surface-3 px-1 text-[9px] font-bold leading-4 text-muted">E</span>}
            <span className="truncate">
              {track.artists.map((a, i) => (
                <span key={a.id}>
                  {i > 0 && ', '}
                  <Link to={`/artist/${a.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-fg hover:underline">
                    <Highlight text={a.name} query={query} />
                  </Link>
                </span>
              ))}
            </span>
          </p>
        </div>
      </div>
      {showAlbum && note ? (
        <span className="hidden truncate font-display text-[13px] italic text-accent/90 md:block" title={note}>
          {note}
        </span>
      ) : showAlbum && (
        <Link to={`/album/${track.album?.id}`} className="hidden truncate font-display italic text-muted hover:text-fg hover:underline md:block">
          <Highlight text={track.album?.name ?? ''} query={query} />
        </Link>
      )}
      {showAdded && <span className="hidden truncate text-xs text-muted lg:block">{addedAt ? relativeDate(addedAt) : ''}</span>}
      <div className="flex w-[104px] items-center justify-end gap-1">
        <LikeButton track={track} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [&[aria-pressed=true]]:opacity-100" />
        <span className="w-10 text-right text-xs tabular-nums text-muted">{formatTime(track.duration_ms)}</span>
        <button
          aria-label={`More options for ${track.name}`}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            onMenu(track, { x: r.left - 180, y: r.bottom + 4 })
          }}
          className="rounded-full p-1 text-muted opacity-100 hover:text-fg md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
})

export function artistLine(t: Track) {
  return artistNames(t.artists)
}
