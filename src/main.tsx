import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

// Apply persisted theme before first paint to avoid a flash.
try {
  const raw = localStorage.getItem('sonora.settings.v1')
  const s = raw ? (JSON.parse(raw) as { state?: { theme?: string; accent?: string; animation?: string } }).state : undefined
  const dark = s?.theme === 'light' ? false : s?.theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : true
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  if (s?.accent) document.documentElement.style.setProperty('--accent', s.accent)
  if (s?.animation) document.documentElement.dataset.motion = s.animation
} catch {
  /* ignore */
}

// A "Play in Sonora" link may arrive before you're logged in: keep its plan for after login.
try {
  const p = new URLSearchParams(location.search).get('p')
  if (p && location.pathname.replace(/\/$/, '').endsWith('/ask')) sessionStorage.setItem('sonora.pendingAsk', p)
} catch {
  /* ignore */
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
