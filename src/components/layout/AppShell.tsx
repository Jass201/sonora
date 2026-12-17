import { cloneElement, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useOutlet } from 'react-router'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { WifiOff } from 'lucide-react'
import { useAuth } from '@/store/auth'
import { toast } from '@/store/ui'
import { useSettings } from '@/store/settings'
import { initSdk } from '@/store/player'
import { onSessionExpired } from '@/lib/spotify/auth'
import { onRateLimited } from '@/lib/spotify/client'
import { useOnline } from '@/hooks/misc'
import { useShortcuts, useThemeEffects } from '@/hooks/useAppEffects'
import { TopNav, MobileNav } from './Sidebar'
import { PlayerBar, MiniPlayer } from '../player/PlayerBar'
import { NowPlaying } from '../player/NowPlaying'
import { SidePanel, SleepTimerModal } from '../player/panels'
import { CommandPalette } from '../CommandPalette'
import { SidePressing } from '../SidePressing'
import { Standby, useAutoStandby } from '../Standby'
import { AddToPlaylistModal, CreatePlaylistModal, ErrorBoundary, Toasts } from '../GlobalModals'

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
  useAutoStandby()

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
      <div className="grain relative flex h-dvh flex-col overflow-hidden">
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
        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <TopNav scrolled={scrolled} />
          <div
            ref={scroller}
            onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
            className="scroll-thin relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
            id="main-scroll"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={location.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transition} className="min-h-full w-full pb-40 md:pb-36 xl:px-4 3xl:px-10 4xl:px-16">
                <ErrorBoundary resetKey={location.pathname}>{outlet && cloneElement(outlet)}</ErrorBoundary>
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
        {/* fade content out beneath the floating player */}
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-36 bg-gradient-to-t from-[var(--bg)] via-[color-mix(in_srgb,var(--bg)_75%,transparent)] to-transparent md:h-32" aria-hidden />
        <PlayerBar />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-40 md:hidden">
          <div className="pointer-events-auto">
            <MiniPlayer />
            <MobileNav />
          </div>
        </div>
        <SidePanel />
        <NowPlaying />
        <CommandPalette />
        <CreatePlaylistModal />
        <AddToPlaylistModal />
        <SleepTimerModal />
        <Toasts />
        <SidePressing />
        <Standby />
      </div>
    </MotionConfig>
  )
}
