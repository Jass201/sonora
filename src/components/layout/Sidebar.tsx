import { useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { motion } from 'framer-motion'
import { BarChart3, ChevronDown, Compass, Gamepad2, Heart, History, House, Library, LogOut, Plus, Search, Settings, User as UserIcon, WandSparkles } from 'lucide-react'
import { useSettings, type NavKey } from '@/store/settings'
import { useUI } from '@/store/ui'
import { useAuth } from '@/store/auth'
import { cn, pickImage } from '@/lib/utils'
import { Artwork } from '../ui/primitives'
import { Menu } from '../ui/overlays'
import { openSideB } from '../SidePressing'

export const NAV: { key: NavKey; to: string; label: string; icon: typeof House; primary?: boolean }[] = [
  { key: 'home', to: '/', label: 'Listen', icon: House, primary: true },
  { key: 'discover', to: '/discover', label: 'Discover', icon: Compass, primary: true },
  { key: 'library', to: '/library', label: 'Library', icon: Library, primary: true },
  { key: 'search', to: '/search', label: 'Search', icon: Search, primary: true },
  { key: 'recent', to: '/recent', label: 'Recently Played', icon: History },
  { key: 'liked', to: '/liked', label: 'Liked Songs', icon: Heart },
  { key: 'stats', to: '/stats', label: 'Listening Stats', icon: BarChart3 },
  { key: 'smart', to: '/smart', label: 'Smart Playlists', icon: WandSparkles },
  { key: 'arcade', to: '/arcade', label: 'Arcade', icon: Gamepad2 },
]

export function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="relative block h-7 w-7 shrink-0" aria-hidden>
        <span className="vinyl absolute inset-0" style={{ ['--label' as string]: 'var(--accent)' }} />
      </span>
      {!collapsed && <span className="font-display text-[22px] font-semibold italic leading-none tracking-tight">Sonora</span>}
    </span>
  )
}

const isActive = (pathname: string, to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to))

/** Desktop navigation across the top of the page. */
export function TopNav({ scrolled }: { scrolled: boolean }) {
  const items = useSettings((s) => s.sidebarItems)
  const location = useLocation()
  const navigate = useNavigate()
  const setPalette = useUI((s) => s.setPalette)
  const openCreate = useUI((s) => s.openCreatePlaylist)
  const user = useAuth((s) => s.user)
  const logout = useAuth((s) => s.logout)
  const taps = useRef<number[]>([])
  const [more, setMore] = useState<{ x: number; y: number } | null>(null)
  const [account, setAccount] = useState<{ x: number; y: number } | null>(null)
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  // Keys missing from older saved settings count as visible
  const primary = NAV.filter((n) => n.primary && items[n.key] !== false)
  const secondary = NAV.filter((n) => !n.primary && items[n.key] !== false)
  const secondaryActive = secondary.find((n) => isActive(location.pathname, n.to))

  return (
    <header className={cn('absolute inset-x-0 top-0 z-30 transition-[background,border-color,backdrop-filter] duration-300', scrolled ? 'glass !border-x-0 !border-t-0' : 'border-b border-transparent')}>
      <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-6 px-4 md:px-8">
        <NavLink
          to="/"
          aria-label="Sonora home"
          className="shrink-0"
          onClick={() => {
            const now = performance.now()
            taps.current = taps.current.filter((t) => now - t < 1600).concat(now)
            if (taps.current.length >= 5) {
              taps.current = []
              openSideB()
            }
          }}
        >
          <Logo />
        </NavLink>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {primary.map((n) => {
            const active = isActive(location.pathname, n.to)
            return (
              <NavLink key={n.key} to={n.to} className={cn('relative px-3 py-2 text-sm font-medium transition-colors', active ? 'text-fg' : 'text-muted hover:text-fg')}>
                {n.label}
                {active && <motion.span layoutId="nav-underline" className="absolute inset-x-3 -bottom-0.5 h-[2px] rounded-full bg-accent" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              </NavLink>
            )
          })}
          {secondary.length > 0 && (
            <button
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setMore({ x: r.left, y: r.bottom + 6 })
              }}
              className={cn('relative flex items-center gap-1 px-3 py-2 text-sm font-medium transition-colors', secondaryActive ? 'text-fg' : 'text-muted hover:text-fg')}
              aria-haspopup="menu"
            >
              {secondaryActive?.label ?? 'More'} <ChevronDown className="h-3.5 w-3.5" />
              {secondaryActive && <motion.span layoutId="nav-underline" className="absolute inset-x-3 -bottom-0.5 h-[2px] rounded-full bg-accent" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            </button>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setPalette(true)} className="group flex h-9 items-center gap-2.5 rounded-full border border-line px-3.5 text-sm text-subtle transition-colors hover:border-line-strong hover:text-fg" aria-label="Open search (Ctrl+K)">
            <Search className="h-4 w-4" />
            <span className="hidden lg:inline">Find music</span>
            <kbd className="hidden rounded border border-line px-1.5 text-[10px] font-medium sm:block">{isMac ? '⌘' : 'Ctrl'} K</kbd>
          </button>
          <button onClick={() => openCreate()} aria-label="Create playlist" title="Create playlist" className="hidden h-9 w-9 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-accent hover:text-accent md:flex">
            <Plus className="h-4 w-4" />
          </button>
          <button
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setAccount({ x: r.right - 220, y: r.bottom + 6 })
            }}
            aria-label="Account menu"
            className="shrink-0 rounded-full p-0.5 ring-1 ring-line transition hover:ring-line-strong"
          >
            <Artwork src={pickImage(user?.images, 64)} alt={user?.display_name ?? 'Account'} className="h-8 w-8" rounded="rounded-full" />
          </button>
        </div>
      </div>
      <Menu anchor={more} onClose={() => setMore(null)} items={secondary.map((n) => ({ label: n.label, icon: <n.icon />, onSelect: () => navigate(n.to) }))} />
      <Menu
        anchor={account}
        onClose={() => setAccount(null)}
        items={[
          { label: user?.display_name ?? 'Profile', icon: <UserIcon />, onSelect: () => window.open(`https://open.spotify.com/user/${user?.id}`, '_blank', 'noopener'), disabled: !user },
          { label: 'Settings', icon: <Settings />, onSelect: () => navigate('/settings') },
          { label: 'Log out', icon: <LogOut />, danger: true, onSelect: logout },
        ]}
      />
    </header>
  )
}

export function MobileNav() {
  const location = useLocation()
  const items = NAV.filter((n) => n.primary)
  return (
    <nav aria-label="Main" className="glass mx-3 mb-[max(env(safe-area-inset-bottom),10px)] grid grid-cols-5 rounded-full md:hidden">
      {[...items, { key: 'settings', to: '/settings', label: 'Settings', icon: Settings }].map((n) => {
        const active = isActive(location.pathname, n.to)
        return (
          <NavLink key={n.key} to={n.to} className={cn('relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium', active ? 'text-fg' : 'text-muted')}>
            <n.icon className={cn('h-5 w-5', active && 'text-accent')} />
            {n.label}
            {active && <motion.span layoutId="mnav" className="absolute bottom-1 h-1 w-1 rounded-full bg-accent" />}
          </NavLink>
        )
      })}
    </nav>
  )
}
