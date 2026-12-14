import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Info, Pause, Play, Radio, RefreshCw, Save, ThumbsDown } from 'lucide-react'
import { useRecs, startRadio } from '@/store/recs'
import { useAuth } from '@/store/auth'
import { usePlayer } from '@/store/player'
import { useUI } from '@/store/ui'
import { clearBlocked, type Mix } from '@/lib/recommend'
import type { Track } from '@/lib/spotify/types'
import { artistNames, cn, pickImage, relativeDate } from '@/lib/utils'
import { MediaCard, Shelf } from '@/components/ui/cards'
import { Artwork, Badge, Button, EmptyState, ErrorState } from '@/components/ui/primitives'
import { TrackList } from '@/components/ui/TrackList'

export function ForYouPage() {
  const r = useRecs()
  const user = useAuth((s) => s.user)
  const openCreate = useUI((s) => s.openCreatePlaylist)
  const [how, setHow] = useState(false)
  useEffect(() => void r.load(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const freshTracks = useMemo(() => r.fresh.map((x) => x.track), [r.fresh])
  const name = user?.display_name?.split(' ')[0]
  const playFresh = (i: number) => void usePlayer.getState().playTracks(freshTracks, i, { name: 'Fresh finds', path: '/for-you' })
  const notForMeMenu = (t: Track) => [{ label: `Not for me — less ${t.artists[0]?.name}`, icon: <ThumbsDown />, onSelect: () => t.artists[0] && r.notForMe(t.artists[0]) }]

  return (
    <div className="px-4 pt-20 md:px-8">
      <p className="text-sm font-medium text-accent">For you</p>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-5xl font-semibold md:text-6xl" style={{ lineHeight: 1, letterSpacing: '-0.03em' }}>
          Picked for <span className="italic text-accent">{name ?? 'you'}.</span>
        </h1>
        <div className="flex items-center gap-2">
          <button onClick={() => setHow((h) => !h)} aria-expanded={how} className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm text-muted transition-colors hover:border-line-strong hover:text-fg">
            <Info className="h-4 w-4" /> How it works
          </button>
          <Button variant="secondary" disabled={r.status === 'loading'} onClick={() => void r.load(true)}>
            <RefreshCw className={cn('h-4 w-4', r.status === 'loading' && 'animate-spin')} /> New picks
          </Button>
        </div>
      </div>
      <AnimatePresence>
        {how && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-5 grid gap-4 rounded-[8px] border border-line bg-surface/50 p-5 text-sm text-muted md:grid-cols-3">
              {[
                ['1 · Learn your taste', 'Your top artists, recent plays and liked songs, straight from your Spotify account.'],
                ['2 · Listen to the crowd', 'Sonora reads public playlists that feature your favourite artists and scores songs that keep turning up beside them, and more so when several of your artists point to the same song.'],
                ['3 · Keep it fresh', 'Songs you already know are filtered out, no artist gets more than two spots, and every pick says why it’s here. “Not for me” removes an artist for good.'],
              ].map(([t, d]) => (
                <div key={t}>
                  <p className="font-display text-base font-semibold text-fg">{t}</p>
                  <p className="mt-1">{d}</p>
                </div>
              ))}
              <p className="text-xs text-subtle md:col-span-3">
                This is a recommendation algorithm that runs in your browser on your Spotify data, not a chatbot. Nothing is sent anywhere except Spotify.{' '}
                <button
                  onClick={() => {
                    clearBlocked()
                    void r.load(true)
                  }}
                  className="underline hover:text-fg"
                >
                  Reset “Not for me”
                </button>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {r.at && r.status === 'ready' && <p className="mt-3 text-xs text-subtle">Updated {relativeDate(new Date(r.at).toISOString())}</p>}

      {r.status === 'loading' && !r.fresh.length && <Pressing step={r.step} />}
      {r.status === 'error' && !r.fresh.length && (
        <div className="mt-8">
          <ErrorState message={r.error ?? 'Something went wrong.'} onRetry={() => void r.load(true)} />
        </div>
      )}

      {r.fresh.length > 0 && (
        <section className="mt-10">
          <div className="rule-heading mb-1">
            <h2 className="whitespace-nowrap font-display text-2xl font-semibold md:text-[28px]">Fresh finds</h2>
            <div className="order-last flex shrink-0 gap-2">
              <Button variant="ghost" className="h-9 px-3" onClick={() => openCreate(freshTracks)} aria-label="Save as playlist">
                <Save className="h-4 w-4" /> <span className="hidden sm:inline">Save</span>
              </Button>
              <Button className="h-9 whitespace-nowrap px-4" onClick={() => playFresh(0)}>
                <Play className="h-4 w-4" fill="currentColor" /> Play all
              </Button>
            </div>
          </div>
          <p className="mb-3 text-sm text-muted">Songs you haven’t played, mostly from artists who are new to you.</p>
          <div className="-mx-3">
            <TrackList tracks={freshTracks} notes={r.fresh.map((x) => x.reason)} onPlay={playFresh} extraMenu={(t) => notForMeMenu(t)} />
          </div>
        </section>
      )}

      {r.mixes.length > 0 && (
        <section className="mt-14">
          <div className="rule-heading mb-4">
            <h2 className="font-display text-2xl font-semibold md:text-[28px]">Your daily mixes</h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {r.mixes.map((m, i) => (
              <MixCard key={m.id} mix={m} index={i} />
            ))}
          </div>
        </section>
      )}

      {r.because.map((b) => (
        <div key={b.artist.id} className="-mx-3 mt-14">
          <Shelf title={`Because you played ${b.artist.name}`} subtitle="Songs that share playlists with them" badge={<Badge tone="local">Picks</Badge>}>
            {b.recs.map((x, i) => (
              <MediaCard
                key={x.track.id}
                to={`/album/${x.track.album.id}`}
                image={pickImage(x.track.album.images)}
                title={x.track.name}
                subtitle={artistNames(x.track.artists)}
                onPlay={() => void usePlayer.getState().playTracks(b.recs.map((y) => y.track), i, { name: `Because you played ${b.artist.name}` })}
              />
            ))}
          </Shelf>
        </div>
      ))}

      {r.status === 'ready' && !r.fresh.length && !r.mixes.length && (
        <EmptyState title="No picks yet" description="Sonora couldn’t find enough community playlists featuring your artists. Listen a bit more, then press New picks." />
      )}
    </div>
  )
}

function Pressing({ step }: { step: string }) {
  return (
    <div className="mt-12 flex flex-col items-center gap-5 py-10 text-center">
      <div className="relative h-28 w-28">
        <div className="vinyl spin absolute inset-0" />
      </div>
      <p className="font-display text-xl italic">{step || 'Getting started…'}</p>
      <p className="max-w-sm text-sm text-muted">This takes a few seconds the first time. Results are kept for six hours.</p>
    </div>
  )
}

function MixCard({ mix, index }: { mix: Mix; index: number }) {
  const [open, setOpen] = useState(false)
  const path = `/for-you#${mix.id}`
  const active = usePlayer((s) => s.context?.path === path)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const play = (i = 0) => (active && i === 0 ? void usePlayer.getState().togglePlay() : void usePlayer.getState().playTracks(mix.tracks, i, { name: mix.title, path }))
  const tints = ['var(--accent)', '#3aa39a', '#d6a24a']
  return (
    <div className={cn('rounded-[8px] border border-line bg-surface/40 p-3 transition-colors', open && 'md:col-span-3')}>
      <div className={cn('flex gap-4', open ? 'flex-col sm:flex-row' : 'flex-col')}>
        <button onClick={() => play()} className={cn('group relative aspect-square w-full shrink-0 overflow-hidden rounded-[4px] text-left', open && 'sm:max-w-[260px]')} aria-label={`Play ${mix.title}`}>
          <div className="grid h-full w-full grid-cols-2 grid-rows-2">
            {[0, 1, 2, 3].map((k) => (
              <Artwork key={k} src={mix.artists[k % mix.artists.length]?.image} alt="" className="h-full w-full" rounded="rounded-none" />
            ))}
          </div>
          <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, transparent 30%, color-mix(in srgb, ${tints[index % 3]} 85%, #000))` }} />
          <div className="absolute inset-x-0 bottom-0 p-4 text-white">
            <p className="text-xs opacity-80">Daily mix {index + 1}</p>
            <p className="font-display text-2xl font-semibold leading-tight">{mix.title}</p>
          </div>
          <span className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-black opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
            {active && isPlaying ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm text-muted">
            {mix.artists.map((a) => a.name).join(', ')} and more · {mix.tracks.length} songs
          </p>
          <div className="mt-2 flex gap-2">
            <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-fg">
              {open ? 'Hide songs' : 'Show songs'} <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
            </button>
            {mix.tracks[0] && (
              <button onClick={() => void startRadio(mix.tracks[0]!)} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-fg">
                <Radio className="h-3.5 w-3.5" /> Radio
              </button>
            )}
          </div>
          {open && (
            <div className="-mx-3 mt-2">
              <TrackList tracks={mix.tracks} onPlay={(i) => play(i)} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
