/**
 * Spotify OAuth 2.0 Authorization Code Flow with PKCE.
 * No client secret is ever used or stored — PKCE is designed for public clients.
 */

const TOKEN_KEY = 'sonora.auth.v1'
const VERIFIER_KEY = 'sonora.pkce.verifier'
const STATE_KEY = 'sonora.pkce.state'
const CLIENT_ID_KEY = 'sonora.clientId'

export const SCOPES = [
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'streaming',
  'user-library-read',
  'user-library-modify',
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-private',
  'playlist-modify-public',
  'user-read-recently-played',
  'user-top-read',
  'user-follow-read',
  'user-follow-modify',
]

export interface TokenSet {
  accessToken: string
  refreshToken: string
  expiresAt: number // epoch ms
  scope: string
}

export function getClientId(): string {
  return (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined)?.trim() || localStorage.getItem(CLIENT_ID_KEY) || ''
}
export function setClientId(id: string) {
  localStorage.setItem(CLIENT_ID_KEY, id.trim())
}
export function clientIdFromEnv() {
  return Boolean((import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined)?.trim())
}
export function getRedirectUri(): string {
  return (import.meta.env.VITE_SPOTIFY_REDIRECT_URI as string | undefined)?.trim() || `${window.location.origin}${import.meta.env.BASE_URL}callback`
}

// ---------- PKCE helpers ----------
function randomString(length: number) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'
  const values = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(values, (v) => chars[v % chars.length]).join('')
}
async function sha256(plain: string) {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(plain))
}
function base64url(buf: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

export async function beginLogin() {
  const clientId = getClientId()
  if (!clientId) throw new Error('Add your Spotify Client ID first.')
  const verifier = randomString(64)
  const state = randomString(24)
  const challenge = base64url(await sha256(verifier))
  sessionStorage.setItem(VERIFIER_KEY, verifier)
  sessionStorage.setItem(STATE_KEY, state)
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SCOPES.join(' '),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    redirect_uri: getRedirectUri(),
    state,
  })
  window.location.assign(`https://accounts.spotify.com/authorize?${params}`)
}

export async function completeLogin(search: string): Promise<TokenSet> {
  const params = new URLSearchParams(search)
  const error = params.get('error')
  if (error) throw new Error(error === 'access_denied' ? 'You declined access to Spotify.' : `Spotify returned an error: ${error}`)
  const code = params.get('code')
  const state = params.get('state')
  const expectedState = sessionStorage.getItem(STATE_KEY)
  const verifier = sessionStorage.getItem(VERIFIER_KEY)
  if (!code) throw new Error('Missing authorization code.')
  if (!state || state !== expectedState || !verifier) throw new Error('Login session mismatch. Please try logging in again.')
  sessionStorage.removeItem(STATE_KEY)
  sessionStorage.removeItem(VERIFIER_KEY)

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: getRedirectUri(),
      client_id: getClientId(),
      code_verifier: verifier,
    }),
  })
  if (!res.ok) throw new Error(await describeTokenError(res))
  const tokens = toTokenSet(await res.json())
  saveTokens(tokens)
  return tokens
}

async function describeTokenError(res: Response) {
  try {
    const body = (await res.json()) as { error?: string; error_description?: string }
    if (body.error_description?.toLowerCase().includes('redirect')) return 'Redirect URI mismatch — register it exactly in your Spotify app settings.'
    return body.error_description || body.error || `Token request failed (${res.status}).`
  } catch {
    return `Token request failed (${res.status}).`
  }
}

function toTokenSet(json: { access_token: string; refresh_token?: string; expires_in: number; scope?: string }, prev?: TokenSet): TokenSet {
  return {
    accessToken: json.access_token,
    // PKCE refresh tokens rotate; keep the old one if a new one isn't issued.
    refreshToken: json.refresh_token ?? prev?.refreshToken ?? '',
    expiresAt: Date.now() + (json.expires_in - 60) * 1000,
    scope: json.scope ?? prev?.scope ?? '',
  }
}

// ---------- Storage ----------
let memoryTokens: TokenSet | null = null

export function loadTokens(): TokenSet | null {
  if (memoryTokens) return memoryTokens
  try {
    const raw = localStorage.getItem(TOKEN_KEY)
    memoryTokens = raw ? (JSON.parse(raw) as TokenSet) : null
  } catch {
    memoryTokens = null
  }
  return memoryTokens
}
function saveTokens(t: TokenSet) {
  memoryTokens = t
  localStorage.setItem(TOKEN_KEY, JSON.stringify(t))
}
export function clearTokens() {
  memoryTokens = null
  localStorage.removeItem(TOKEN_KEY)
}
export function isLoggedIn() {
  return Boolean(loadTokens()?.refreshToken)
}

// ---------- Refresh (single-flight) ----------
let refreshing: Promise<TokenSet> | null = null
const listeners = new Set<() => void>()
export function onSessionExpired(cb: () => void) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export async function refreshTokens(): Promise<TokenSet> {
  if (refreshing) return refreshing
  const current = loadTokens()
  if (!current?.refreshToken) throw new SessionExpiredError()
  refreshing = (async () => {
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: current.refreshToken, client_id: getClientId() }),
    })
    if (!res.ok) {
      if (res.status === 400 || res.status === 401) {
        clearTokens()
        listeners.forEach((l) => l())
        throw new SessionExpiredError()
      }
      throw new Error(`Could not refresh Spotify session (${res.status}).`)
    }
    const next = toTokenSet(await res.json(), current)
    saveTokens(next)
    return next
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

export async function getAccessToken(): Promise<string> {
  const t = loadTokens()
  if (!t) throw new SessionExpiredError()
  if (Date.now() < t.expiresAt) return t.accessToken
  return (await refreshTokens()).accessToken
}

export class SessionExpiredError extends Error {
  constructor() {
    super('Your Spotify session has expired. Please log in again.')
    this.name = 'SessionExpiredError'
  }
}
