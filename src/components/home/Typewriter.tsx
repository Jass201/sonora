import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface Seg {
  text: string
  em?: boolean
  accent?: boolean
}
export type Message = Seg[]

/**
 * Types a sequence of messages as if someone were talking to you.
 * A `null` message is still loading: typing waits there with a blinking caret.
 * Click anywhere on it to finish instantly.
 */
export function Typewriter({
  messages,
  onProgress,
  render,
  speed = 24,
  className,
}: {
  messages: (Message | null)[]
  onProgress?: (doneCount: number) => void
  render?: (i: number, node: ReactNode) => ReactNode
  speed?: number
  className?: string
}) {
  const reduce = typeof window !== 'undefined' && (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off')
  const [pos, setPos] = useState<{ msg: number; char: number }>({ msg: 0, char: 0 })
  const [skip, setSkip] = useState(reduce)
  const progressRef = useRef(onProgress)
  progressRef.current = onProgress

  const lengths = messages.map((m) => (m ? m.reduce((s, seg) => s + seg.text.length, 0) : -1))

  useEffect(() => {
    const { msg, char } = pos
    if (msg >= messages.length) return
    const len = lengths[msg]!
    if (len < 0) return // still loading: wait
    if (skip) {
      // finish everything that's ready
      let m = msg
      while (m < messages.length && lengths[m]! >= 0) m++
      setPos({ msg: m, char: 0 })
      return
    }
    if (char >= len) {
      const t = setTimeout(() => setPos({ msg: msg + 1, char: 0 }), 380)
      return () => clearTimeout(t)
    }
    // natural rhythm: pause a little after punctuation
    const flat = messages[msg]!.map((s) => s.text).join('')
    const prev = flat[char - 1] ?? ''
    const delay = /[.!?]/.test(prev) ? speed * 9 : /[,—–:]/.test(prev) ? speed * 5 : speed * (0.6 + Math.random() * 0.8)
    const t = setTimeout(() => setPos({ msg, char: char + 1 + (Math.random() < 0.15 ? 1 : 0) }), delay)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, skip, lengths.join(',')])

  useEffect(() => {
    progressRef.current?.(pos.msg)
  }, [pos.msg])

  const shown = (m: Message, upto: number) => {
    const out: ReactNode[] = []
    let left = upto
    m.forEach((seg, k) => {
      if (left <= 0) return
      const t = seg.text.slice(0, left)
      left -= seg.text.length
      out.push(
        <span key={k} className={cn(seg.em && 'italic', seg.accent && 'text-accent')}>
          {t}
        </span>,
      )
    })
    return out
  }

  return (
    <div className={className} onClick={() => setSkip(true)} aria-live="polite">
      {messages.map((m, i) => {
        if (i > pos.msg) return null
        const typing = i === pos.msg
        const node = (
          <span>
            {m ? shown(m, typing ? pos.char : Infinity) : null}
            {typing && <span className="ml-0.5 inline-block h-[0.9em] w-[3px] translate-y-[0.12em] animate-pulse rounded-full bg-accent align-baseline" aria-hidden />}
          </span>
        )
        return <span key={i}>{render ? render(i, node) : node}</span>
      })}
    </div>
  )
}
