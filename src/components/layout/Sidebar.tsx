import { useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { motion } from 'framer-motion'
import { BarChart3, ChevronDown, Compass, Gamepad2, Heart, History, House, Keyboard, Library, LogOut, Monitor, Moon, Plus, Search, Settings, Sparkles, Sun, User as UserIcon, WandSparkles } from 'lucide-react'
import { ACCENTS, useSettings, type NavKey } from '@/store/settings'
import { useUI } from '@/store/ui'
import { useAuth } from '@/store/auth'
import { cn, pickImage } from '@/lib/utils'
import { Artwork } from '../ui/primitives'
import { Popover } from '../ui/overlays'
import { JS_GOLD, openSideB } from '../SidePressing'

export const NAV: { key: NavKey; to: string; label: string; icon: typeof House; primary?: boolean; desc?: string }[] = [
  { key: 'home', to: '/', label: 'Listen', icon: House, primary: true },
  { key: 'foryou', to: '/for-you', label: 'For You', icon: Sparkles, primary: true },
  { key: 'discover', to: '/discover', label: 'Discover', icon: Compass, primary: true },
  { key: 'library', to: '/library', label: 'Library', icon: Library, primary: true },
  { key: 'search', to: '/search', label: 'Search', icon: Search, primary: true },
  { key: 'recent', to: '/recent', label: 'Recently Played', icon: History, desc: 'Your last 50 plays' },
  { key: 'liked', to: '/liked', label: 'Liked Songs', icon: Heart, desc: 'Every song you’ve hearted' },
  { key: 'stats', to: '/stats', label: 'Listening Stats', icon: BarChart3, desc: 'Top artists, genres and listening time' },
  { key: 'smart', to: '/smart', label: 'Smart Playlists', icon: WandSparkles, desc: 'Build playlists from your taste' },
  { key: 'arcade', to: '/arcade', label: 'Arcade', icon: Gamepad2, desc: 'Minigames that match your music' },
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

/** Desktop navigation across the top. Morphs into a floating pill once you scroll. */
export function TopNav({ scrolled }: { scrolled: boolean }) {
  const items = useSettings((s) => s.sidebarItems)
  const location = useLocation()
  const navigate = useNavigate()
  const setPalette = useUI((s) => s.setPalette)
  const openCreate = useUI((s) => s.openCreatePlaylist)
  const user = useAuth((s) => s.user)
  const taps = useRef<number[]>([])
  const [more, setMore] = useState<DOMRect | null>(null)
  const [account, setAccount] = useState<DOMRect | null>(null)
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  // Keys missing from older saved settings count as visible
  const primary = NAV.filter((n) => n.primary && items[n.key] !== false)
  const secondary = NAV.filter((n) => !n.primary && items[n.key] !== false)
  const secondaryActive = secondary.find((n) => isActive(location.pathname, n.to))

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-30 px-3 pt-2 md:px-6">
      <div
        className={cn(
          'pointer-events-auto mx-auto flex items-center gap-5 transition-all duration-500 ease-[cubic-bezier(.2,.8,.2,1)]',
          scrolled ? 'glass h-14 max-w-[min(1400px,72vw)] rounded-full px-4 shadow-[var(--shadow)]' : 'h-14 max-w-none rounded-none border border-transparent px-1 md:px-2 xl:px-6 3xl:px-12 4xl:px-[4.5rem]',
        )}
      >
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
        <nav aria-label="Main" className="hidden items-center gap-0.5 md:flex">
          {primary.map((n) => {
            const active = isActive(location.pathname, n.to)
            return (
              <NavLink key={n.key} to={n.to} className={cn('relative rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors', active ? 'text-fg' : 'text-muted hover:text-fg')}>
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-hover ring-1 ring-line" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                <span className="relative flex items-center gap-1.5">
                  {n.key === 'foryou' && <Sparkles className={cn('h-3.5 w-3.5', active ? 'text-accent' : '')} />}
                  {n.label}
                </span>
                {active && <motion.span layoutId="nav-dot" className="absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              </NavLink>
            )
          })}
          {secondary.length > 0 && (
            <button
              onClick={(e) => setMore(more ? null : e.currentTarget.getBoundingClientRect())}
              className={cn('relative flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors', secondaryActive || more ? 'text-fg' : 'text-muted hover:text-fg')}
              aria-haspopup="dialog"
              aria-expanded={Boolean(more)}
            >
              {secondaryActive && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-hover ring-1 ring-line" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <span className="relative">{secondaryActive?.label ?? 'More'}</span>
              <ChevronDown className={cn('relative h-3.5 w-3.5 transition-transform', more && 'rotate-180')} />
            </button>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setPalette(true)} className="group flex h-9 items-center gap-2.5 rounded-full border border-line bg-surface/40 px-3.5 text-sm text-subtle transition-colors hover:border-line-strong hover:text-fg" aria-label="Open search (Ctrl+K)">
            <Search className="h-4 w-4" />
            <span className="hidden lg:inline">Find music</span>
            <kbd className="hidden rounded border border-line px-1.5 text-[10px] font-medium sm:block">{isMac ? '⌘' : 'Ctrl'} K</kbd>
          </button>
          <button onClick={() => openCreate()} aria-label="Create playlist" title="Create playlist" className="hidden h-9 w-9 items-center justify-center rounded-full border border-line bg-surface/40 text-muted transition-colors hover:border-accent hover:text-accent md:flex">
            <Plus className="h-4 w-4" />
          </button>
          <button
            onClick={(e) => setAccount(account ? null : e.currentTarget.getBoundingClientRect())}
            aria-label="Account and appearance"
            aria-expanded={Boolean(account)}
            className={cn('shrink-0 rounded-full p-0.5 ring-2 transition', account ? 'ring-accent' : 'ring-line hover:ring-line-strong')}
          >
            <Artwork src={pickImage(user?.images, 64)} alt={user?.display_name ?? 'Account'} className="h-8 w-8" rounded="rounded-full" />
          </button>
        </div>
      </div>

      <Popover anchor={more} onClose={() => setMore(null)} label="More pages" width={380}>
        <div className="grid grid-cols-1 gap-1 p-2">
          {secondary.map((n, i) => {
            const active = isActive(location.pathname, n.to)
            return (
              <motion.button
                key={n.key}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.03 }}
                onClick={() => {
                  setMore(null)
                  navigate(n.to)
                }}
                className={cn('group flex items-center gap-3 rounded-[10px] p-2.5 text-left transition-colors hover:bg-hover', active && 'bg-hover')}
              >
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] transition-colors', active ? 'bg-accent text-white' : 'bg-surface-3 text-muted group-hover:bg-accent/15 group-hover:text-accent')}>
                  <n.icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-[16px] font-semibold">{n.label}</span>
                  {n.desc && <span className="block truncate text-xs text-muted">{n.desc}</span>}
                </span>
              </motion.button>
            )
          })}
        </div>
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-xs text-subtle">
          <span>Tip: {isMac ? '⌘' : 'Ctrl'} K jumps anywhere</span>
          <button
            onClick={() => {
              setMore(null)
              navigate('/settings')
            }}
            className="font-semibold hover:text-fg"
          >
            Customise menu
          </button>
        </div>
      </Popover>

      <AccountPanel anchor={account} onClose={() => setAccount(null)} />
    </header>
  )
}

function AccountPanel({ anchor, onClose }: { anchor: DOMRect | null; onClose: () => void }) {
  const user = useAuth((s) => s.user)
  const logout = useAuth((s) => s.logout)
  const theme = useSettings((s) => s.theme)
  const accent = useSettings((s) => s.accent)
  const secret = useSettings((s) => s.secretPressing)
  const set = useSettings((s) => s.set)
  const navigate = useNavigate()
  const go = (to: string) => {
    onClose()
    navigate(to)
  }
  const swatches = [...ACCENTS, ...(secret ? [{ name: 'JS Gold', value: JS_GOLD }] : [])]
  return (
    <Popover anchor={anchor} onClose={onClose} label="Account and appearance" width={320} align="right">
      <div className="relative overflow-hidden p-4">
        <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full opacity-40 blur-3xl" style={{ background: 'var(--dyn-1)' }} />
        <div className="relative flex items-center gap-3">
          <Artwork src={pickImage(user?.images, 128)} alt="" className="h-12 w-12" rounded="rounded-full" />
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold">{user?.display_name ?? 'Spotify listener'}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1db954]" /> Connected to Spotify
            </p>
          </div>
        </div>
      </div>
      <div className="space-y-3 border-t border-line p-4">
        <div>
          <p className="mb-1.5 text-xs text-subtle">Theme</p>
          <div className="grid grid-cols-3 gap-1 rounded-full bg-surface-2 p-1">
            {([['dark', 'Dark', Moon], ['light', 'Light', Sun], ['system', 'Auto', Monitor]] as const).map(([v, l, Icon]) => (
              <button key={v} onClick={() => set({ theme: v })} aria-pressed={theme === v} className={cn('relative flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition-colors', theme === v ? 'text-fg' : 'text-muted hover:text-fg')}>
                {theme === v && <motion.span layoutId="acct-theme" className="absolute inset-0 rounded-full bg-surface-3 shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <Icon className="relative h-3.5 w-3.5" />
                <span className="relative">{l}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-xs text-subtle">Accent</p>
          <div className="flex flex-wrap gap-2">
            {swatches.map((a) => (
              <button key={a.value} onClick={() => set({ accent: a.value })} aria-label={a.name} title={a.name} className={cn('h-7 w-7 rounded-full transition-transform hover:scale-110', accent === a.value && 'ring-2 ring-fg ring-offset-2 ring-offset-[var(--surface)]')} style={{ background: a.value }} />
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-line p-1.5">
        {[
          { label: 'Settings', icon: Settings, on: () => go('/settings') },
          { label: 'Keyboard shortcuts', icon: Keyboard, on: () => go('/settings#shortcuts') },
          { label: 'Open profile on Spotify', icon: UserIcon, on: () => (onClose(), window.open(`https://open.spotify.com/user/${user?.id}`, '_blank', 'noopener')) },
        ].map((it) => (
          <button key={it.label} onClick={it.on} className="flex w-full items-center gap-3 rounded-[8px] px-3 py-2 text-left text-sm text-fg/90 hover:bg-hover">
            <it.icon className="h-4 w-4 text-muted" /> {it.label}
          </button>
        ))}
        <button
          onClick={() => {
            onClose()
            logout()
          }}
          className="flex w-full items-center gap-3 rounded-[8px] px-3 py-2 text-left text-sm text-red-400 hover:bg-red-500/10"
        >
          <LogOut className="h-4 w-4" /> Log out
        </button>
      </div>
    </Popover>
  )
}

export function MobileNav() {
  const location = useLocation()
  const items = NAV.filter((n) => n.primary)
  return (
    <nav aria-label="Main" className="glass mx-3 mb-[max(env(safe-area-inset-bottom),10px)] grid grid-cols-6 rounded-full md:hidden">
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
