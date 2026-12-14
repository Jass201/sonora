import { useEffect, useRef, useState } from 'react'
import { extractPalette, DEFAULT_PALETTE, type Palette } from '@/lib/color'
import { getPosition, usePlayer } from '@/store/player'

export function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

export function usePalette(url: string | undefined): Palette {
  const [p, setP] = useState<Palette>(DEFAULT_PALETTE)
  useEffect(() => {
    let alive = true
    extractPalette(url).then((x) => alive && setP(x))
    return () => {
      alive = false
    }
  }, [url])
  return p
}

/** Playback position, re-rendering at a modest rate (for text). Bars use rAF directly. */
export function usePosition(intervalMs = 500) {
  const [pos, setPos] = useState(getPosition())
  const isPlaying = usePlayer((s) => s.isPlaying)
  const positionMs = usePlayer((s) => s.positionMs)
  useEffect(() => {
    setPos(getPosition())
    if (!isPlaying) return
    const t = setInterval(() => setPos(getPosition()), intervalMs)
    return () => clearInterval(t)
  }, [isPlaying, positionMs, intervalMs])
  return pos
}

/** Calls cb every animation frame while playing. */
export function usePlaybackFrame(cb: (pos: number, duration: number) => void) {
  const cbRef = useRef(cb)
  cbRef.current = cb
  const isPlaying = usePlayer((s) => s.isPlaying)
  const positionMs = usePlayer((s) => s.positionMs)
  const duration = usePlayer((s) => s.durationMs)
  useEffect(() => {
    cbRef.current(getPosition(), duration)
    if (!isPlaying) return
    let raf = 0
    const tick = () => {
      cbRef.current(getPosition(), usePlayer.getState().durationMs)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [isPlaying, positionMs, duration])
}

export function useMediaQuery(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const h = () => setM(mq.matches)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [q])
  return m
}

export function useInView<T extends Element>(onEnter: () => void, enabled = true) {
  const ref = useRef<T>(null)
  const cb = useRef(onEnter)
  cb.current = onEnter
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && cb.current(), { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [enabled])
  return ref
}
