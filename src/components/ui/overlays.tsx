import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Modal({ open, onClose, title, children, className }: { open: boolean; onClose: () => void; title: string; children: ReactNode; className?: string }) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className={cn('relative w-full max-w-md rounded-t-[10px] border border-line bg-surface p-6 shadow-[var(--shadow)] sm:rounded-[10px]', className)}
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-muted hover:bg-hover hover:text-fg">
                <X className="h-4 w-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export interface MenuItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  /** Draw a separator above this item. */
  divider?: boolean
  hint?: string
}

/** Context menu anchored to a point (right-click) or element (button). */
export function Menu({ anchor, items, onClose }: { anchor: { x: number; y: number } | null; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  useLayoutEffect(() => {
    if (!anchor) return setPos(null)
    const el = ref.current
    const w = el?.offsetWidth ?? 220
    const h = el?.offsetHeight ?? 200
    setPos({ x: Math.min(anchor.x, window.innerWidth - w - 8), y: anchor.y + h > window.innerHeight - 8 ? Math.max(8, anchor.y - h) : anchor.y })
  }, [anchor])

  useEffect(() => {
    if (!anchor) return
    const close = (e: Event) => {
      if (ref.current && e.target instanceof Node && ref.current.contains(e.target)) return
      onClose()
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), onClose())
    setTimeout(() => {
      window.addEventListener('pointerdown', close)
      window.addEventListener('scroll', onClose, true)
    })
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('scroll', onClose, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [anchor, onClose])

  return createPortal(
    <AnimatePresence>
      {anchor && (
        <motion.div
          ref={ref}
          role="menu"
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.14 }}
          style={{ left: pos?.x ?? anchor.x, top: pos?.y ?? anchor.y }}
          className="panel fixed z-[90] min-w-[240px] rounded-[10px] p-1.5 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8),0_0_0_1px_var(--line)]"
        >
          {items.map((it) => [
            it.divider && <div key={`${it.label}-div`} className="mx-2 my-1 h-px bg-line" role="separator" />,
            <button
              key={it.label}
              role="menuitem"
              disabled={it.disabled}
              onClick={() => {
                onClose()
                it.onSelect()
              }}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-hover disabled:opacity-40',
                it.danger ? 'text-red-400' : 'text-fg/90',
              )}
            >
              <span className="text-muted [&>svg]:h-4 [&>svg]:w-4">{it.icon}</span>
              <span className="flex-1">{it.label}</span>
              {it.hint && <kbd className="rounded border border-line px-1.5 text-[10px] text-subtle">{it.hint}</kbd>}
            </button>,
          ])}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/** A rich panel anchored under a trigger element (used by the top bar menus). */
export function Popover({ anchor, onClose, children, width = 340, align = 'left', label }: { anchor: DOMRect | null; onClose: () => void; children: ReactNode; width?: number; align?: 'left' | 'right'; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!anchor) return
    const close = (e: Event) => {
      if (ref.current && e.target instanceof Node && ref.current.contains(e.target)) return
      onClose()
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), onClose())
    const t = setTimeout(() => window.addEventListener('pointerdown', close))
    window.addEventListener('keydown', key, true)
    window.addEventListener('resize', onClose)
    return () => {
      clearTimeout(t)
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('resize', onClose)
    }
  }, [anchor, onClose])
  const left = anchor ? Math.max(8, Math.min(window.innerWidth - width - 8, align === 'left' ? anchor.left - 12 : anchor.right - width)) : 0
  return createPortal(
    <AnimatePresence>
      {anchor && (
        <motion.div
          ref={ref}
          role="dialog"
          aria-label={label}
          initial={{ opacity: 0, y: -8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98, transition: { duration: 0.12 } }}
          transition={{ type: 'spring', stiffness: 520, damping: 36 }}
          style={{ left, top: anchor.bottom + 10, width, transformOrigin: align === 'left' ? 'top left' : 'top right' }}
          className="panel fixed z-[90] overflow-hidden rounded-[14px] shadow-[0_30px_80px_-24px_rgb(0_0_0/0.85),0_0_0_1px_var(--line)]"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
