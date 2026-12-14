import { forwardRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, Music2, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'

export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean; size?: 'sm' | 'md' | 'lg' }>(
  function IconButton({ label, active, size = 'md', className, children, ...rest }, ref) {
    const dims = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9'
    return (
      <button
        ref={ref}
        type="button"
        aria-label={label}
        title={label}
        aria-pressed={active}
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center rounded-full transition-all duration-200',
          'text-muted hover:text-fg hover:bg-hover active:scale-90 disabled:pointer-events-none disabled:opacity-35',
          active && 'text-accent hover:text-accent',
          dims,
          className,
        )}
        {...rest}
      >
        {children}
        {active && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-accent" />}
      </button>
    )
  },
)

export function Button({
  variant = 'primary',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full px-5 h-10 text-sm font-semibold transition-all duration-200 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none',
        variant === 'primary' && 'bg-accent text-white shadow-[0_8px_30px_-8px_var(--accent)] hover:brightness-110',
        variant === 'secondary' && 'bg-surface-2 text-fg border border-line hover:bg-surface-3',
        variant === 'ghost' && 'text-muted hover:text-fg hover:bg-hover',
        variant === 'danger' && 'bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Artwork({
  src,
  alt,
  className,
  rounded = 'rounded-[4px]',
  priority,
}: {
  src?: string
  alt: string
  className?: string
  rounded?: string
  priority?: boolean
}) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  return (
    <div className={cn('relative overflow-hidden bg-surface-2', rounded, className)}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn('h-full w-full object-cover transition-[opacity,transform,filter] duration-500', loaded ? 'opacity-100 blur-0' : 'opacity-0 blur-md scale-105')}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-surface-2 to-surface-3 text-subtle">
          <Music2 className="h-1/3 w-1/3 max-h-10 max-w-10" strokeWidth={1.5} />
        </div>
      )}
      {!loaded && src && !failed && <div className="shimmer absolute inset-0" />}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('shimmer rounded-lg', className)} aria-hidden />
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      {icon && <div className="mb-1 flex h-14 w-14 items-center justify-center rounded-[6px] bg-surface-2 text-muted">{icon}</div>}
      <h3 className="text-lg font-semibold">{title}</h3>
      {description && <p className="max-w-md text-sm text-muted text-balance">{description}</p>}
      {action}
    </motion.div>
  )
}

export function ErrorState({ message, onRetry, compact }: { message: string; onRetry?: () => void; compact?: boolean }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-[6px] border border-red-500/15 bg-red-500/[0.06] text-sm', compact ? 'p-3' : 'p-5')} role="alert">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
      <div className="flex-1">
        <p className="text-fg/90">{message}</p>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-muted hover:bg-hover hover:text-fg">
          <RefreshCw className="h-3 w-3" /> Retry
        </button>
      )}
    </div>
  )
}

export function Badge({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'spotify' | 'local' | 'warn' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
        tone === 'default' && 'bg-surface-3 text-muted',
        tone === 'spotify' && 'bg-[#1db954]/15 text-[#1ed760]',
        tone === 'local' && 'bg-amber-400/10 text-amber-400',
        tone === 'warn' && 'bg-orange-500/10 text-orange-400',
      )}
    >
      {children}
    </span>
  )
}

export function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim()
  if (!q) return <>{text}</>
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'ig'))
  return (
    <>
      {parts.map((p, i) =>
        p.toLowerCase() === q.toLowerCase() ? (
          <mark key={i} className="rounded-sm bg-accent/25 px-0.5 text-fg">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300', checked ? 'bg-accent' : 'bg-surface-3')}
    >
      <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 35 }} className={cn('absolute top-1 h-4 w-4 rounded-full bg-white shadow', checked ? 'right-1' : 'left-1')} />
    </button>
  )
}

export function Segmented<T extends string>({ value, options, onChange, layoutId }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; layoutId: string }) {
  return (
    <div className="inline-flex rounded-full bg-surface-2 p-1" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors', value === o.value ? 'text-fg' : 'text-muted hover:text-fg')}
        >
          {value === o.value && <motion.span layoutId={layoutId} className="absolute inset-0 rounded-full bg-surface-3 shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export function EqualizerIcon({ playing, className }: { playing: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex h-3.5 items-end gap-[2px]', className)} aria-hidden>
      {[0, 0.2, 0.4].map((d) => (
        <span key={d} className="eq-bar w-[3px] rounded-full bg-accent" style={{ height: '100%', animationDelay: `${d}s`, animationPlayState: playing ? 'running' : 'paused' }} />
      ))}
    </span>
  )
}
