import { cloneElement, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useOutlet } from 'react-router'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { ChevronLeft, ChevronRight, LogOut, Search, Settings, User as UserIcon, WifiOff } from 'lucide-react'
import { useAuth } from '@/store/auth'
import { useUI, toast } from '@/store/ui'
import { useSettings } from '@/store/settings'
import { initSdk } from '@/store/player'
import { onSessionExpired } from '@/lib/spotify/auth'
import { onRateLimited } from '@/lib/spotify/client'
import { useOnline } from '@/hooks/misc'
import { useShortcuts, useThemeEffects } from '@/hooks/useAppEffects'
import { cn, pickImage } from '@/lib/utils'
import { Sidebar, MobileNav } from './Sidebar'
import { PlayerBar, MiniPlayer } from '../player/PlayerBar'
import { NowPlaying } from '../player/NowPlaying'
import { SidePanel, SleepTimerModal } from '../player/panels'
import { CommandPalette } from '../CommandPalette'
import { AddToPlaylistModal, CreatePlaylistModal, ErrorBoundary, Toasts } from '../GlobalModals'
import { Menu } from '../ui/overlays'
import { Artwork } from '../ui/primitives'

export function AppShell() {
  const loggedIn = useAuth((s) => s.loggedIn)
  const loadUser = useAuth((s) => s.loadUser)
  const logout = useAuth((s) => s.logout)
  const animation = useSettings((s) => s.animation)
  const landing = useSettings((s) => s.landingPage)
  const location = useLocation()
  const outlet = useOutlet()
  const scroller = useRef<HTMLDivElement>(null)
  const online = useOnline()
  const [scrolled, setScrolled] = useState(false)
  const [firstLoad] = useState(() => location.pathname === '/' && landing !== '/' ? landing : null)

  useThemeEffects()
  useShortcuts()

  useEffect(() => {
    if (!loggedIn) return
    void loadUser()
    initSdk()
    const offExpired = onSessionExpired(() => {
      logout()
      toast({ title: 'Session expired', description: 'Please log in to Spotify again.', tone: 'error' })
    })
    let last = 0
    const offRate = onRateLimited((s) => {
      if (Date.now() - last < 10_000) return
      last = Date.now()
      toast({ title: 'Slowing down', description: `Spotify asked us to wait ${s}s. Retrying automatically.` })
    })
    return () => {
      offExpired()
      offRate()
    }
  }, [loggedIn, loadUser, logout])

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [location.pathname])

  if (!loggedIn) return <Navigate to="/login" replace />
  if (firstLoad && location.pathname === '/' && location.key === 'default') return <Navigate to={firstLoad} replace />

  const transition = animation === 'full' ? { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const } : { duration: animation === 'reduced' ? 0.12 : 0 }

  return (
    <MotionConfig reducedMotion={animation === 'off' ? 'always' : 'user'}>
      <div className="relative flex h-dvh flex-col overflow-hidden">
        <div className="ambient pointer-events-none fixed inset-0 -z-0" aria-hidden />
        <AnimatePresence>
          {!online && (
            <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="relative z-50 overflow-hidden bg-amber-500 text-black">
              <p className="flex items-center justify-center gap-2 py-1.5 text-xs font-semibold">
                <WifiOff className="h-3.5 w-3.5" /> You're offline. Cached pages still work; new content will load when you reconnect.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="relative flex min-h-0 flex-1">
          <Sidebar />
          <main className="relative m-0 flex min-w-0 flex-1 flex-col overflow-hidden md:m-3 md:rounded-2xl md:border md:border-line md:bg-surface/40">
            <TopBar scrolled={scrolled} />
            <div
              ref={scroller}
              onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
              className="scroll-thin relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
              id="main-scroll"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={location.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transition} className="min-h-full pb-10">
                  <ErrorBoundary resetKey={location.pathname}>{outlet && cloneElement(outlet)}</ErrorBoundary>
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
        </div>
        <PlayerBar />
        <MiniPlayer />
        <MobileNav />
        <SidePanel />
        <NowPlaying />
        <CommandPalette />
        <CreatePlaylistModal />
        <AddToPlaylistModal />
        <SleepTimerModal />
        <Toasts />
      </div>
    </MotionConfig>
  )
}

function TopBar({ scrolled }: { scrolled: boolean }) {
  const navigate = useNavigate()
  const setPalette = useUI((s) => s.setPalette)
  const user = useAuth((s) => s.user)
  const logout = useAuth((s) => s.logout)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
  return (
    <header className={cn('absolute inset-x-0 top-0 z-30 flex h-16 items-center gap-2 px-4 transition-all duration-300 md:px-6', scrolled && 'glass !border-x-0 !border-t-0')}>
      <div className="hidden gap-1 md:flex">
        <button onClick={() => navigate(-1)} aria-label="Go back" className="rounded-full bg-fg/10 p-1.5 text-fg/80 hover:bg-fg/20 hover:text-fg">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button onClick={() => navigate(1)} aria-label="Go forward" className="rounded-full bg-fg/10 p-1.5 text-fg/80 hover:bg-fg/20 hover:text-fg">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      <button onClick={() => setPalette(true)} className="group mx-auto flex h-10 w-full max-w-md items-center gap-3 rounded-full border border-line bg-surface-2/70 px-4 text-sm text-subtle backdrop-blur transition-all hover:border-line-strong hover:bg-surface-2 md:mx-0 md:ml-2" aria-label="Open search (Ctrl+K)">
        <Search className="h-4 w-4 transition-colors group-hover:text-fg" />
        <span className="flex-1 text-left">What do you want to hear?</span>
        <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 text-[10px] font-medium sm:block">{isMac ? '⌘' : 'Ctrl'} K</kbd>
      </button>
      <button
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setMenu({ x: r.right - 220, y: r.bottom + 6 })
        }}
        aria-label="Account menu"
        className="ml-auto shrink-0 rounded-full p-0.5 ring-2 ring-transparent transition hover:ring-line-strong"
      >
        <Artwork src={pickImage(user?.images, 64)} alt={user?.display_name ?? 'Account'} className="h-9 w-9" rounded="rounded-full" />
      </button>
      <Menu
        anchor={menu}
        onClose={() => setMenu(null)}
        items={[
          { label: user?.display_name ?? 'Profile', icon: <UserIcon />, onSelect: () => window.open(`https://open.spotify.com/user/${user?.id}`, '_blank', 'noopener') , disabled: !user },
          { label: 'Settings', icon: <Settings />, onSelect: () => navigate('/settings') },
          { label: 'Log out', icon: <LogOut />, danger: true, onSelect: logout },
        ]}
      />
    </header>
  )
}
