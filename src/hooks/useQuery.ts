import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '@/lib/spotify/client'

export interface QueryResult<T> {
  data: T | undefined
  error: string | null
  loading: boolean
  reload: () => void
}

/** Small async data hook. Caching lives in the Spotify client, so this stays simple. */
export function useQuery<T>(fn: (() => Promise<T>) | null, deps: unknown[]): QueryResult<T> {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(Boolean(fn))
  const [nonce, setNonce] = useState(0)
  const fnRef = useRef(fn)
  fnRef.current = fn

  useEffect(() => {
    const f = fnRef.current
    if (!f) {
      setLoading(false)
      return
    }
    let alive = true
    setLoading(true)
    setError(null)
    f()
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(errorMessage(e)))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  return { data, error, loading, reload }
}

/** Infinite paging helper for offset-based Spotify endpoints. */
export function usePaged<T>(fetchPage: ((offset: number) => Promise<{ items: T[]; next: string | null; total: number }>) | null, deps: unknown[]) {
  const [items, setItems] = useState<T[]>([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const offsetRef = useRef(0)
  const busy = useRef(false)
  const gen = useRef(0)
  const fnRef = useRef(fetchPage)
  fnRef.current = fetchPage

  const loadMore = useCallback(async () => {
    const f = fnRef.current
    if (!f || busy.current) return
    busy.current = true
    const g = gen.current
    setLoading(true)
    try {
      const page = await f(offsetRef.current)
      if (g !== gen.current) return
      setItems((prev) => [...prev, ...page.items])
      setTotal(page.total)
      offsetRef.current += page.items.length
      setHasMore(Boolean(page.next) && page.items.length > 0)
    } catch (e) {
      if (g === gen.current) setError(errorMessage(e))
    } finally {
      busy.current = false
      if (g === gen.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    gen.current++
    busy.current = false
    offsetRef.current = 0
    setItems([])
    setHasMore(true)
    setError(null)
    void loadMore()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  const reset = useCallback(() => {
    gen.current++
    busy.current = false
    offsetRef.current = 0
    setItems([])
    setHasMore(true)
    setError(null)
    void loadMore()
  }, [loadMore])

  return { items, total, hasMore, loading, error, loadMore, reset, setItems }
}
