import { useEffect } from 'react'
import { usePlayer } from '@/store/player'
import { useSettings } from '@/store/settings'
import { useUI } from '@/store/ui'
import { useLibrary } from '@/store/library'
import { extractPalette } from '@/lib/color'
import { isTypingTarget, pickImage } from '@/lib/utils'

/** Applies theme, accent, motion and dynamic artwork colours to CSS variables. */
export function useThemeEffects() {
  const theme = useSettings((s) => s.theme)
  const accent = useSettings((s) => s.accent)
  const animation = useSettings((s) => s.animation)
  const dynamic = useSettings((s) => s.dynamicBackground)
  const art = usePlayer((s) => pickImage(s.current?.track.album?.images, 300))

  useEffect(() => {
    const root = document.documentElement
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      root.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#12100e' : '#f4efe6')
    }
    apply()
    if (theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accent)
  }, [accent])

  useEffect(() => {
    document.documentElement.dataset.motion = animation
  }, [animation])

  useEffect(() => {
    const root = document.documentElement
    if (!dynamic || !art) {
      root.style.setProperty('--dyn-1', accent)
      root.style.setProperty('--dyn-2', accent)
      root.style.setProperty('--dyn-dark', 'rgb(24 24 27)')
      return
    }
    let alive = true
    extractPalette(art).then((p) => {
      if (!alive) return
      root.style.setProperty('--dyn-1', p.primary)
      root.style.setProperty('--dyn-2', p.secondary)
      root.style.setProperty('--dyn-dark', p.dark)
    })
    return () => {
      alive = false
    }
  }, [art, dynamic, accent])
}

/** Global keyboard shortcuts. Never fires while typing in an input. */
export function useShortcuts() {
  const enabled = useSettings((s) => s.shortcutsEnabled)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      const ui = useUI.getState()
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        ui.setPalette(!ui.paletteOpen)
        return
      }
      if (e.key === 'Escape') {
        if (ui.closeTopmost()) e.preventDefault()
        return
      }
      if (!enabled || isTypingTarget(e.target) || ui.paletteOpen) return
      const p = usePlayer.getState()
      if (mod && e.key === 'ArrowRight') {
        e.preventDefault()
        void p.next()
      } else if (mod && e.key === 'ArrowLeft') {
        e.preventDefault()
        void p.previousTrack()
      } else if (mod || e.altKey) {
        return
      } else if (e.code === 'Space') {
        if (e.target instanceof HTMLButtonElement) return // let buttons handle space natively
        e.preventDefault()
        void p.togglePlay()
      } else if (e.key === 'm' || e.key === 'M') p.toggleMute()
      else if ((e.key === 'l' || e.key === 'L') && p.current) void useLibrary.getState().toggle(p.current.track.uri, p.current.track.name)
      else if (e.key === 'q' || e.key === 'Q') ui.togglePanel('queue')
      else if (e.key === 'f' || e.key === 'F') ui.setNowPlaying(!ui.nowPlayingOpen)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}

export const SHORTCUTS: [string, string][] = [
  ['Space', 'Play / Pause'],
  ['Ctrl/⌘ + K', 'Search'],
  ['Ctrl/⌘ + →', 'Next track'],
  ['Ctrl/⌘ + ←', 'Previous track'],
  ['M', 'Mute'],
  ['L', 'Like current song'],
  ['Q', 'Open queue'],
  ['F', 'Full-screen player'],
  ['Esc', 'Close modal or overlay'],
]
