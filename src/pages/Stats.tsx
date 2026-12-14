import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { motion } from 'framer-motion'
import { Clock, Disc3, Headphones, Sparkles, Users } from 'lucide-react'
import { useQuery } from '@/hooks/useQuery'
import { getTopArtists, getTopTracks, type TimeRange } from '@/lib/spotify/api'
import { useHistory } from '@/store/history'
import { usePlayer } from '@/store/player'
import { formatDuration, pickImage } from '@/lib/utils'
import { Artwork, Badge, EmptyState, ErrorState, Segmented, Skeleton } from '@/components/ui/primitives'
import { TrackList } from '@/components/ui/TrackList'

const DAY = 864e5

export function StatsPage() {
  const [range, setRange] = useState<TimeRange>('short_term')
  const artists = useQuery(() => getTopArtists(range, 20), [range])
  const tracks = useQuery(() => getTopTracks(range, 20), [range])
  const entries = useHistory((s) => s.entries)

  const local = useMemo(() => {
    const now = Date.now()
    const weekStart = new Date(now - 6 * DAY)
    weekStart.setHours(0, 0, 0, 0)
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart.getTime() + i * DAY)
      return { label: d.toLocaleDateString(undefined, { weekday: 'short' }), start: d.getTime(), ms: 0 }
    })
    let total = 0
    let week = 0
    const artistFirst = new Map<string, { name: string; first: number; plays: number }>()
    for (const e of entries) {
      total += e.listenedMs
      if (e.playedAt >= weekStart.getTime()) {
        week += e.listenedMs
        const idx = Math.floor((e.playedAt - weekStart.getTime()) / DAY)
        if (days[idx]) days[idx].ms += e.listenedMs
      }
      for (const a of e.artists) {
        const x = artistFirst.get(a.id)
        if (!x) artistFirst.set(a.id, { name: a.name, first: e.playedAt, plays: 1 })
        else x.plays++
      }
    }
    const discovered = [...artistFirst.entries()].filter(([, v]) => v.first > now - 14 * DAY).sort((a, b) => b[1].plays - a[1].plays).slice(0, 8)
    return { days, total, week, discovered, plays: entries.length }
  }, [entries])

  const knownTop = new Set(artists.data?.items.map((a) => a.id))
  const discovered = local.discovered.filter(([id]) => !knownTop.has(id))

  const genres = useMemo(() => {
    const counts = new Map<string, number>()
    artists.data?.items.forEach((a, i) => (a.genres ?? []).forEach((g) => counts.set(g, (counts.get(g) ?? 0) + (20 - i))))
    const arr = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    const max = arr[0]?.[1] ?? 1
    return arr.map(([g, n]) => ({ g, pct: n / max }))
  }, [artists.data])

  const maxDay = Math.max(1, ...local.days.map((d) => d.ms))

  return (
    <div className="px-4 pt-20 md:px-8">
      <h1 className="font-display text-4xl font-semibold md:text-5xl">Listening stats</h1>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Badge tone="spotify">Spotify</Badge> data comes from your Spotify account. <Badge tone="local">Estimated</Badge> data is recorded locally in this browser while you listen in Sonora.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={<Clock />} label="Total listening time" value={formatDuration(local.total)} tone="local" />
        <StatCard icon={<Headphones />} label="This week" value={formatDuration(local.week)} tone="local" />
        <StatCard icon={<Disc3 />} label="Plays recorded" value={local.plays.toLocaleString()} tone="local" />
        <StatCard icon={<Users />} label="Top artist" value={artists.data?.items[0]?.name ?? '—'} tone="spotify" />
      </div>

      <section className="mt-8 rounded-[8px] border border-line bg-surface/50 p-5">
        <div className="mb-4 flex items-center gap-2">
          <h2 className="text-lg font-bold">Weekly overview</h2>
          <Badge tone="local">Estimated</Badge>
        </div>
        {local.week === 0 ? (
          <p className="text-sm text-muted">No listening recorded in Sonora in the last 7 days.</p>
        ) : (
          <div className="flex h-44 items-end gap-3">
            {local.days.map((d, i) => (
              <div key={d.start} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <span className="text-[10px] tabular-nums text-muted">{d.ms ? `${Math.round(d.ms / 60000)}m` : ''}</span>
                <motion.div initial={{ height: 0 }} animate={{ height: `${(d.ms / maxDay) * 100}%` }} transition={{ delay: i * 0.05, type: 'spring', stiffness: 120, damping: 18 }} className="w-full min-h-[3px] rounded-t-lg bg-gradient-to-t from-accent/60 to-accent" />
                <span className="text-xs text-muted">{d.label}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-bold">Your top <Badge tone="spotify">Spotify</Badge></h2>
        <Segmented layoutId="range" value={range} onChange={setRange} options={[{ value: 'short_term', label: '4 weeks' }, { value: 'medium_term', label: '6 months' }, { value: 'long_term', label: '1 year' }]} />
      </div>

      <div className="mt-4 grid gap-8 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-subtle">Most played artists</h3>
          {artists.error ? <ErrorState message={artists.error} onRetry={artists.reload} /> : (
            <ol className="space-y-1">
              {artists.loading && Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-14" />)}
              {artists.data?.items.slice(0, 10).map((a, i) => (
                <motion.li key={a.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}>
                  <Link to={`/artist/${a.id}`} className="flex items-center gap-4 rounded-xl p-2 hover:bg-hover">
                    <span className="w-6 text-right text-sm font-bold tabular-nums text-subtle">{i + 1}</span>
                    <Artwork src={pickImage(a.images, 64)} alt="" className="h-11 w-11" rounded="rounded-full" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{a.name}</p>
                      <p className="truncate text-xs capitalize text-muted">{a.genres?.slice(0, 2).join(', ')}</p>
                    </div>
                  </Link>
                </motion.li>
              ))}
            </ol>
          )}
        </section>
        <section className="min-w-0">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-subtle">Most played tracks</h3>
          {tracks.error ? <ErrorState message={tracks.error} onRetry={tracks.reload} /> : <TrackList tracks={tracks.data?.items ?? []} loading={tracks.loading} onPlay={(i) => void usePlayer.getState().playTracks(tracks.data!.items, i, { name: 'Your top tracks', path: '/stats' })} />}
        </section>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section className="rounded-[8px] border border-line bg-surface/50 p-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">Favourite genres <Badge tone="spotify">Spotify</Badge></h2>
          <p className="mb-4 text-xs text-muted">Derived from genres Spotify assigns to your top artists.</p>
          {genres.length === 0 ? (
            <p className="text-sm text-muted">Spotify didn't return genre data for your top artists.</p>
          ) : (
            <div className="space-y-2.5">
              {genres.map(({ g, pct }, i) => (
                <div key={g}>
                  <div className="mb-1 flex justify-between text-sm capitalize"><span>{g}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${pct * 100}%` }} transition={{ delay: i * 0.05, duration: 0.6 }} className="h-full rounded-full" style={{ background: `linear-gradient(90deg, var(--accent), var(--dyn-2))` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="rounded-[8px] border border-line bg-surface/50 p-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Sparkles className="h-4 w-4 text-accent" /> Recently discovered <Badge tone="local">Estimated</Badge></h2>
          <p className="mb-4 text-xs text-muted">Artists you first played in Sonora in the last 14 days.</p>
          {discovered.length === 0 ? (
            <EmptyState title="No new discoveries yet" description="Explore moods in Discover to find new artists." />
          ) : (
            <ul className="space-y-1">
              {discovered.map(([id, v]) => (
                <li key={id}>
                  <Link to={`/artist/${id}`} className="flex items-center justify-between rounded-xl p-2 hover:bg-hover">
                    <span className="font-medium">{v.name}</span>
                    <span className="text-xs text-muted">{v.plays} play{v.plays > 1 ? 's' : ''}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

function StatCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: 'local' | 'spotify' }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-[6px] border border-line bg-surface/50 p-4">
      <div className="flex items-center justify-between text-muted [&>svg]:h-4 [&>svg]:w-4">
        {icon}
        <Badge tone={tone}>{tone === 'local' ? 'Est.' : 'Spotify'}</Badge>
      </div>
      <p className="mt-3 truncate text-2xl font-bold tracking-tight">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </motion.div>
  )
}
