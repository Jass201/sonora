import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { motion } from 'framer-motion'
import { Bot, Loader2, MessageCircle, Play, Save } from 'lucide-react'
import { ASSISTANT_URL, decodePlan, resolve, type Plan } from '@/lib/assistant'
import { errorMessage } from '@/lib/spotify/client'
import type { Track } from '@/lib/spotify/types'
import { usePlayer } from '@/store/player'
import { useUI } from '@/store/ui'
import { Button, ErrorState } from '@/components/ui/primitives'
import { TrackList } from '@/components/ui/TrackList'
import { Typewriter } from '@/components/home/Typewriter'

export const PENDING_ASK = 'sonora.pendingAsk'

/** Plays a plan handed over from the Sonora Assistant page in Claude. */
export function AskLandingPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const openCreate = useUI((s) => s.openCreatePlaylist)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [tracks, setTracks] = useState<Track[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const p = params.get('p') ?? sessionStorage.getItem(PENDING_ASK)
    sessionStorage.removeItem(PENDING_ASK)
    if (!p) return setError('This link has no music in it. Ask the assistant again and use “Play in Sonora”.')
    let decoded: Plan
    try {
      decoded = decodePlan(p)
    } catch {
      return setError('This link looks damaged. Ask the assistant again and use “Play in Sonora”.')
    }
    setPlan(decoded)
    // tidy the address bar so a refresh doesn't keep the long link
    if (params.get('p')) navigate('/ask', { replace: true })
    resolve(decoded)
      .then(setTracks)
      .catch((e) => setError(errorMessage(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const play = (i = 0) => tracks && void usePlayer.getState().playTracks(tracks, i, { name: plan?.title ?? 'From Sonora Assistant', path: '/ask' })
  const missing = plan?.songs?.length && tracks ? Math.max(0, plan.songs.length - tracks.length) : 0

  return (
    <div className="mx-auto max-w-5xl px-4 pt-20 md:px-8">
      <p className="flex items-center gap-2 text-sm font-medium text-accent">
        <Bot className="h-4 w-4" /> From Sonora Assistant
      </p>
      <h1 className="mt-1 font-display text-4xl font-semibold md:text-6xl" style={{ lineHeight: 1.02, letterSpacing: '-0.03em' }}>
        {plan?.title ?? 'Your picks'}
      </h1>
      {plan?.reply && <Typewriter messages={[[{ text: plan.reply }]]} speed={14} className="mt-4 max-w-3xl font-display text-xl italic text-fg/80" />}

      {error && (
        <div className="mt-8">
          <ErrorState message={error} />
        </div>
      )}
      {!error && !tracks && (
        <p className="mt-10 flex items-center gap-2 text-muted">
          <Loader2 className="h-5 w-5 animate-spin" /> Finding {plan?.songs?.length ? `${plan.songs.length} songs` : 'your music'} on Spotify…
        </p>
      )}
      {tracks && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mt-8 flex flex-wrap items-center gap-2">
            <Button onClick={() => play(0)}>
              <Play className="h-4 w-4" fill="currentColor" /> Play all
            </Button>
            <Button variant="secondary" onClick={() => openCreate(tracks)}>
              <Save className="h-4 w-4" /> Save as playlist
            </Button>
            {ASSISTANT_URL.startsWith('https://') && (
              <a href={ASSISTANT_URL} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted hover:bg-hover hover:text-fg">
                <MessageCircle className="h-4 w-4" /> Back to the assistant
              </a>
            )}
            <span className="ml-auto text-sm text-muted">
              {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}{missing ? ` · ${missing} couldn’t be found on Spotify` : ''}
            </span>
          </div>
          <div className="-mx-3 mt-4">
            <TrackList tracks={tracks} onPlay={play} />
          </div>
        </motion.div>
      )}
      <p className="mt-10 text-xs text-subtle">
        Want more? <Link to="/" className="underline hover:text-fg">Ask again from Home</Link>
        {ASSISTANT_URL.startsWith('https://') && (
          <>
            {' '}or{' '}
            <a href={ASSISTANT_URL} target="_blank" rel="noreferrer" className="underline hover:text-fg">
              chat with Claude
            </a>
          </>
        )}
        .
      </p>
    </div>
  )
}
