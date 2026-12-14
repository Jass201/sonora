import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, Loader2, Plus, X } from 'lucide-react'
import { useUI } from '@/store/ui'
import { useAuth } from '@/store/auth'
import { addToPlaylist, createPlaylist, getAllMyPlaylists } from '@/lib/spotify/api'
import { errorMessage } from '@/lib/spotify/client'
import type { Playlist } from '@/lib/spotify/types'
import { cn, pickImage } from '@/lib/utils'
import { Modal } from './ui/overlays'
import { Artwork, Button, Toggle } from './ui/primitives'

export function CreatePlaylistModal() {
  const open = useUI((s) => s.createPlaylistOpen)
  const seed = useUI((s) => s.createPlaylistSeed)
  const close = useUI((s) => s.closeCreatePlaylist)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isPublic, setPublic] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setName(seed ? `Queue · ${new Date().toLocaleDateString()}` : '')
      setDescription(seed ? 'Saved from Sonora' : '')
    }
  }, [open, seed])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      const p = await createPlaylist(name.trim(), description.trim(), isPublic)
      if (seed?.length) await addToPlaylist(p.id, seed.map((t) => t.uri))
      toast({ title: 'Playlist created', description: seed?.length ? `${seed.length} songs added to “${p.name}”` : p.name, tone: 'success' })
      close()
      navigate(`/playlist/${p.id}`)
    } catch (err) {
      toast({ title: 'Could not create playlist', description: errorMessage(err), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={close} title={seed ? 'Save as playlist' : 'Create playlist'}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-muted">Name</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required placeholder="My playlist" className="h-11 w-full rounded-xl border border-line bg-surface-2 px-4 text-sm outline-none transition-colors focus:border-accent" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-muted">Description</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} rows={3} placeholder="Add an optional description" className="w-full resize-none rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm outline-none transition-colors focus:border-accent" />
        </label>
        <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3">
          <div>
            <p className="text-sm font-medium">Public</p>
            <p className="text-xs text-muted">Show on your Spotify profile</p>
          </div>
          <Toggle checked={isPublic} onChange={setPublic} label="Public playlist" />
        </div>
        {seed && <p className="text-xs text-muted">{seed.length} songs will be added.</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy || !name.trim()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Create
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function AddToPlaylistModal() {
  const tracks = useUI((s) => s.addToPlaylistTracks)
  const setTracks = useUI((s) => s.setAddToPlaylist)
  const openCreate = useUI((s) => s.openCreatePlaylist)
  const toast = useUI((s) => s.toast)
  const user = useAuth((s) => s.user)
  const [playlists, setPlaylists] = useState<Playlist[] | null>(null)
  const [filter, setFilter] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (!tracks) return
    setFilter('')
    getAllMyPlaylists()
      .then(setPlaylists)
      .catch(() => setPlaylists([]))
  }, [tracks])

  const editable = (playlists ?? []).filter((p) => p.owner.id === user?.id || p.collaborative).filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()))

  const add = async (p: Playlist) => {
    if (!tracks) return
    setBusyId(p.id)
    try {
      await addToPlaylist(p.id, tracks.map((t) => t.uri))
      toast({ title: `Added to ${p.name}`, tone: 'success' })
      setTracks(null)
    } catch (e) {
      toast({ title: 'Could not add to playlist', description: errorMessage(e), tone: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Modal open={Boolean(tracks)} onClose={() => setTracks(null)} title="Add to playlist">
      <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a playlist" className="mb-3 h-10 w-full rounded-xl border border-line bg-surface-2 px-4 text-sm outline-none focus:border-accent" aria-label="Filter playlists" />
      <button
        onClick={() => {
          const t = tracks
          setTracks(null)
          openCreate(t ?? undefined)
        }}
        className="flex w-full items-center gap-3 rounded-xl p-2 text-left text-sm font-medium hover:bg-hover"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-3">
          <Plus className="h-4 w-4" />
        </span>
        New playlist
      </button>
      <div className="scroll-thin max-h-[45vh] overflow-y-auto">
        {!playlists && <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-muted" />}
        {playlists && !editable.length && <p className="p-4 text-center text-sm text-muted">No playlists you can edit.</p>}
        {editable.map((p) => (
          <button key={p.id} disabled={busyId !== null} onClick={() => void add(p)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-hover disabled:opacity-60">
            <Artwork src={pickImage(p.images, 64)} alt="" className="h-10 w-10 shrink-0" rounded="rounded-lg" />
            <span className="flex-1 truncate text-sm">{p.name}</span>
            {busyId === p.id && <Loader2 className="h-4 w-4 animate-spin text-muted" />}
          </button>
        ))}
      </div>
    </Modal>
  )
}

export function Toasts() {
  const toasts = useUI((s) => s.toasts)
  const dismiss = useUI((s) => s.dismiss)
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3 md:bottom-28 md:top-auto" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
            className="panel pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[6px] px-4 py-3 shadow-[var(--shadow)]"
            role={t.tone === 'error' ? 'alert' : 'status'}
          >
            {t.tone === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : t.tone === 'error' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" /> : <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t.title}</p>
              {t.description && <p className="mt-0.5 text-xs text-muted">{t.description}</p>}
            </div>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-subtle hover:text-fg">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string; full?: boolean }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Sonora UI error', error, info.componentStack)
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className={cn('flex flex-col items-center justify-center gap-3 p-10 text-center', this.props.full && 'h-full')}>
        <AlertTriangle className="h-8 w-8 text-red-400" />
        <h2 className="text-lg font-semibold">Something went wrong on this page</h2>
        <p className="max-w-md text-sm text-muted">{this.state.error.message}</p>
        <Button variant="secondary" onClick={() => this.setState({ error: null })}>
          Try again
        </Button>
      </div>
    )
  }
}
