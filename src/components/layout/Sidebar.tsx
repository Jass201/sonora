import { NavLink, useLocation } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, Compass, Heart, History, House, Library, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, WandSparkles } from 'lucide-react'
import { useSettings, type NavKey } from '@/store/settings'
import { useUI } from '@/store/ui'
import { usePlayer } from '@/store/player'
import { useQuery } from '@/hooks/useQuery'
import { getAllMyPlaylists } from '@/lib/spotify/api'
import { cn, pickImage } from '@/lib/utils'
import { Artwork, EqualizerIcon, Skeleton } from '../ui/primitives'

export const NAV: { key: NavKey; to: string; label: string; icon: typeof House }[] = [
  { key: 'home', to: '/', label: 'Home', icon: House },
  { key: 'search', to: '/search', label: 'Search', icon: Search },
  { key: 'discover', to: '/discover', label: 'Discover', icon: Compass },
  { key: 'library', to: '/library', label: 'Your Library', icon: Library },
  { key: 'recent', to: '/recent', label: 'Recently Played', icon: History },
  { key: 'liked', to: '/liked', label: 'Liked Songs', icon: Heart },
  { key: 'stats', to: '/stats', label: 'Listening Stats', icon: BarChart3 },
  { key: 'smart', to: '/smart', label: 'Smart Playlists', icon: WandSparkles },
]

export function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <svg viewBox="0 0 64 64" className="h-8 w-8 shrink-0" aria-hidden>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--accent)" />
            <stop offset="1" stopColor="var(--dyn-2)" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#lg)" opacity="0.18" />
        <g fill="url(#lg)">
          <rect x="14" y="26" width="6" height="12" rx="3" />
          <rect x="24" y="18" width="6" height="28" rx="3" />
          <rect x="34" y="12" width="6" height="40" rx="3" />
          <rect x="44" y="22" width="6" height="20" rx="3" />
        </g>
      </svg>
      <AnimatePresence>
        {!collapsed && (
          <motion.span initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }} className="text-lg font-extrabold tracking-[0.18em]">
            SONORA
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Sidebar() {
  const collapsed = useSettings((s) => s.sidebarCollapsed)
  const items = useSettings((s) => s.sidebarItems)
  const showPlaylists = useSettings((s) => s.showSidebarPlaylists)
  const set = useSettings((s) => s.set)
  const openCreate = useUI((s) => s.openCreatePlaylist)
  const location = useLocation()
  const ctxPath = usePlayer((s) => s.context?.path)
  const isPlaying = usePlayer((s) => s.isPlaying)
  const playlists = useQuery(showPlaylists ? getAllMyPlaylists : null, [showPlaylists])

  const activeKey = NAV.filter((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to))).at(-1)?.key

  return (
    <motion.nav
      aria-label="Main"
      animate={{ width: collapsed ? 76 : 264 }}
      transition={{ type: 'spring', stiffness: 320, damping: 34 }}
      className="hidden shrink-0 flex-col gap-2 overflow-hidden py-3 pl-3 md:flex"
    >
      <div className="glass flex flex-col rounded-2xl p-2">
        <div className="flex h-12 items-center justify-between">
          <Logo collapsed={collapsed} />
          {!collapsed && (
            <button onClick={() => set({ sidebarCollapsed: true })} aria-label="Collapse sidebar" className="rounded-lg p-2 text-muted hover:bg-hover hover:text-fg">
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>
        {collapsed && (
          <button onClick={() => set({ sidebarCollapsed: false })} aria-label="Expand sidebar" className="mx-auto mb-1 rounded-lg p-2 text-muted hover:bg-hover hover:text-fg">
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
        <ul className="mt-1 space-y-0.5">
          {NAV.filter((n) => items[n.key]).map((n) => {
            const active = activeKey === n.key
            return (
              <li key={n.key}>
                <NavLink to={n.to} title={collapsed ? n.label : undefined} className={cn('relative flex h-10 items-center gap-3.5 rounded-xl px-3 text-sm font-medium transition-colors', active ? 'text-fg' : 'text-muted hover:text-fg')}>
                  {active && <motion.span layoutId="nav-indicator" className="absolute inset-0 rounded-xl bg-hover" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                  {active && <motion.span layoutId="nav-bar" className="absolute left-0 top-2 h-6 w-[3px] rounded-full bg-accent" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                  <n.icon className={cn('relative h-[18px] w-[18px] shrink-0', active && 'text-accent')} strokeWidth={active ? 2.4 : 2} />
                  {!collapsed && <span className="relative truncate">{n.label}</span>}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="glass flex min-h-0 flex-1 flex-col rounded-2xl p-2">
        <div className={cn('flex items-center px-2 py-2', collapsed ? 'justify-center' : 'justify-between')}>
          {!collapsed && <span className="text-xs font-semibold uppercase tracking-wider text-subtle">Playlists</span>}
          <button onClick={() => openCreate()} aria-label="Create playlist" title="Create playlist" className="flex items-center gap-1.5 rounded-full bg-surface-3/70 p-1.5 text-muted transition-colors hover:bg-accent hover:text-white">
            <Plus className="h-4 w-4" />
          </button>
        </div>
        {showPlaylists && (
          <div className="scroll-thin min-h-0 flex-1 space-y-0.5 overflow-y-auto">
            {playlists.loading &&
              Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="flex items-center gap-3 p-2">
                  <Skeleton className="h-10 w-10 shrink-0" />
                  {!collapsed && <Skeleton className="h-3 flex-1" />}
                </div>
              ))}
            {playlists.error && !collapsed && <p className="px-2 text-xs text-muted">Couldn't load playlists.</p>}
            {playlists.data?.map((p) => {
              const path = `/playlist/${p.id}`
              const active = location.pathname === path
              return (
                <NavLink key={p.id} to={path} title={p.name} className={cn('group flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-hover', active && 'bg-hover')}>
                  <Artwork src={pickImage(p.images, 64)} alt="" className="h-10 w-10 shrink-0" rounded="rounded-lg" />
                  {!collapsed && (
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-sm', active || ctxPath === path ? 'font-semibold text-accent' : 'text-fg/90')}>{p.name}</p>
                      <p className="truncate text-xs text-subtle">{p.owner.display_name}</p>
                    </div>
                  )}
                  {!collapsed && ctxPath === path && <EqualizerIcon playing={isPlaying} className="mr-1" />}
                </NavLink>
              )
            })}
          </div>
        )}
        <NavLink to="/settings" className={({ isActive }) => cn('mt-1 flex h-10 items-center gap-3.5 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-hover', isActive ? 'text-fg' : 'text-muted hover:text-fg', !showPlaylists && 'mt-auto')}>
          <Settings className="h-[18px] w-[18px] shrink-0" />
          {!collapsed && 'Settings'}
        </NavLink>
      </div>
    </motion.nav>
  )
}

export function MobileNav() {
  const location = useLocation()
  const items = NAV.filter((n) => ['home', 'search', 'discover', 'library'].includes(n.key))
  return (
    <nav aria-label="Main" className="glass mx-2 mb-[max(env(safe-area-inset-bottom),8px)] grid grid-cols-5 rounded-2xl md:hidden">
      {[...items, { key: 'settings', to: '/settings', label: 'Settings', icon: Settings }].map((n) => {
        const active = n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)
        return (
          <NavLink key={n.key} to={n.to} className={cn('relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium', active ? 'text-fg' : 'text-muted')}>
            {active && <motion.span layoutId="mnav" className="absolute top-1 h-1 w-6 rounded-full bg-accent" />}
            <n.icon className={cn('h-5 w-5', active && 'text-accent')} />
            {n.label === 'Your Library' ? 'Library' : n.label}
          </NavLink>
        )
      })}
    </nav>
  )
}
