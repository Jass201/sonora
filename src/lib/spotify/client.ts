import { getAccessToken, refreshTokens, SessionExpiredError } from './auth'

const BASE = 'https://api.spotify.com/v1'

export class SpotifyError extends Error {
  status: number
  reason?: string
  constructor(status: number, message: string, reason?: string) {
    super(message)
    this.name = 'SpotifyError'
    this.status = status
    this.reason = reason
  }
}

type Query = Record<string, string | number | boolean | undefined | null>

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  query?: Query
  body?: unknown
  /** Cache GET responses for this many ms (default 60s for GET; 0 disables). */
  ttl?: number
  signal?: AbortSignal
}

interface CacheEntry {
  expires: number
  promise: Promise<unknown>
}
const cache = new Map<string, CacheEntry>()
const MAX_CACHE = 400

export function invalidate(prefix: string) {
  for (const key of cache.keys()) if (key.includes(prefix)) cache.delete(key)
}
export function clearCache() {
  cache.clear()
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

function buildUrl(path: string, query?: Query) {
  const url = new URL(path.startsWith('http') ? path : BASE + path)
  if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  return url.toString()
}

/** Rate-limit listeners so the UI can show a gentle notice. */
const rateListeners = new Set<(seconds: number) => void>()
export function onRateLimited(cb: (seconds: number) => void) {
  rateListeners.add(cb)
  return () => rateListeners.delete(cb)
}

export async function spotify<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET'
  const url = buildUrl(path, opts.query)
  const ttl = method === 'GET' ? (opts.ttl ?? 60_000) : 0

  if (ttl > 0) {
    const hit = cache.get(url)
    if (hit && hit.expires > Date.now()) return hit.promise as Promise<T>
  }

  const promise = execute<T>(url, method, opts)
  if (ttl > 0) {
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value as string)
    cache.set(url, { expires: Date.now() + ttl, promise })
    promise.catch(() => cache.delete(url))
  }
  return promise
}

async function execute<T>(url: string, method: string, opts: RequestOptions): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) throw new SpotifyError(0, 'You are offline. Reconnect to load music from Spotify.', 'offline')

  let attempt = 0
  let refreshed = false
  while (true) {
    attempt++
    const token = await getAccessToken()
    let res: Response
    try {
      res = await fetch(url, {
        method,
        signal: opts.signal,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      })
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      if (attempt < 3) {
        await sleep(500 * attempt, opts.signal)
        continue
      }
      throw new SpotifyError(0, 'Network error while contacting Spotify.', 'network')
    }

    if (res.status === 401 && !refreshed) {
      refreshed = true
      try {
        await refreshTokens()
      } catch {
        throw new SessionExpiredError()
      }
      continue
    }
    if (res.status === 429 && attempt <= 3) {
      const retryAfter = Math.min(Number(res.headers.get('Retry-After') ?? '2') || 2, 30)
      rateListeners.forEach((l) => l(retryAfter))
      await sleep(retryAfter * 1000, opts.signal)
      continue
    }
    if (res.status >= 500 && attempt <= 2) {
      await sleep(800 * attempt, opts.signal)
      continue
    }
    if (!res.ok) throw await toError(res)

    if (res.status === 204) return undefined as T
    const text = await res.text()
    if (!text) return undefined as T
    try {
      return JSON.parse(text) as T
    } catch {
      return text as unknown as T
    }
  }
}

async function toError(res: Response): Promise<SpotifyError> {
  let message = ''
  let reason: string | undefined
  try {
    const body = (await res.json()) as { error?: { message?: string; reason?: string } }
    message = body.error?.message ?? ''
    reason = body.error?.reason
  } catch {
    /* empty */
  }
  const friendly: Record<number, string> = {
    400: 'Spotify could not process this request.',
    401: 'Your Spotify session is no longer valid.',
    403: 'Spotify refused this request. This feature may be unavailable for your app tier or account (playback control requires Spotify Premium).',
    404: 'Not found on Spotify — or no active playback device.',
    429: 'Spotify is rate-limiting requests. Please wait a moment.',
  }
  if (reason === 'NO_ACTIVE_DEVICE') message = 'No active Spotify device. Pick a device from the devices menu.'
  if (reason === 'PREMIUM_REQUIRED') message = 'Spotify Premium is required to control playback.'
  return new SpotifyError(res.status, message ? `${friendly[res.status] ?? 'Spotify error.'} (${message})` : (friendly[res.status] ?? `Spotify error ${res.status}.`), reason)
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  return 'Something went wrong.'
}
