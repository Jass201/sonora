import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { Download, ExternalLink, LogOut, Trash2 } from 'lucide-react'
import { ACCENTS, useSettings, type AnimationLevel, type LandingPage, type ThemeMode } from '@/store/settings'
import { useAuth } from '@/store/auth'
import { useHistory } from '@/store/history'
import { usePlayer } from '@/store/player'
import { useUI, toast } from '@/store/ui'
import { localLyricsCount } from '@/lib/lyrics'
import { getClientId } from '@/lib/spotify/auth'
import { cn, pickImage } from '@/lib/utils'
import { SHORTCUTS } from '@/hooks/useAppEffects'
import { Artwork, Badge, Button, Segmented, Toggle } from '@/components/ui/primitives'
import { NAV } from '@/components/layout/Sidebar'
import { JS_GOLD } from '@/components/SidePressing'
import { ASSISTANT_URL } from '@/lib/assistant'
import { openStandby } from '@/components/Standby'

function Section({ id, title, children, description }: { id?: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-[6px] border border-line bg-surface/50 p-5 md:p-6">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      <div className="mt-4 divide-y divide-line">{children}</div>
    </section>
  )
}
function Row({ label, hint, children, badge }: { label: string; hint?: ReactNode; children: ReactNode; badge?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-medium">{label} {badge}</p>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
const SpotifyManaged = () => <Badge tone="spotify">Handled by Spotify</Badge>

export function SettingsPage() {
  const s = useSettings()
  const user = useAuth((x) => x.user)
  const logout = useAuth((x) => x.logout)
  const entries = useHistory((x) => x.entries)
  const clearHistory = useHistory((x) => x.clear)
  const sdkStatus = usePlayer((x) => x.sdkStatus)
  const sdkMessage = usePlayer((x) => x.sdkMessage)
  const output = usePlayer((x) => x.output)
  const remote = usePlayer((x) => x.remoteDevice)
  const togglePanel = useUI((x) => x.togglePanel)
  const location = useLocation()
  const [endpoint, setEndpoint] = useState(s.lyrics.endpoint)
  const [aiKey, setAiKey] = useState(s.aiKey)

  useEffect(() => {
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView({ behavior: 'smooth' })
  }, [location.hash])

  const exportHistory = () => {
    const blob = new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'sonora-listening-history.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pt-20 md:px-8">
      <h1 className="font-display text-4xl font-semibold md:text-5xl">Settings</h1>

      <Section title="Appearance">
        <Row label="Theme">
          <Segmented<ThemeMode> layoutId="theme" value={s.theme} onChange={(theme) => s.set({ theme })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'System' }]} />
        </Row>
        <Row label="Accent colour">
          <div className="flex items-center gap-2">
            {[...ACCENTS, ...(s.secretPressing ? [{ name: 'JS Gold — from the secret pressing', value: JS_GOLD }] : [])].map((a) => (
              <button key={a.value} onClick={() => s.set({ accent: a.value })} aria-label={a.name} title={a.name} className={cn('h-7 w-7 rounded-full transition-transform hover:scale-110', s.accent === a.value && 'ring-2 ring-fg ring-offset-2 ring-offset-bg')} style={{ background: a.value }} />
            ))}
            <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-line-strong" title="Custom colour" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }}>
              <input type="color" value={s.accent} onChange={(e) => s.set({ accent: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Custom accent colour" />
            </label>
          </div>
        </Row>
        <Row label="Dynamic artwork backgrounds" hint="Tint the app with colours from the current album cover.">
          <Toggle checked={s.dynamicBackground} onChange={(v) => s.set({ dynamicBackground: v })} label="Dynamic artwork backgrounds" />
        </Row>
        <Row label="Animation intensity" hint="“Off” also applies automatically if your system prefers reduced motion.">
          <Segmented<AnimationLevel> layoutId="anim" value={s.animation} onChange={(animation) => s.set({ animation })} options={[{ value: 'full', label: 'Full' }, { value: 'reduced', label: 'Reduced' }, { value: 'off', label: 'Off' }]} />
        </Row>
        <Row label="Player style">
          <Segmented layoutId="pstyle" value={s.playerStyle} onChange={(playerStyle) => s.set({ playerStyle })} options={[{ value: 'expanded', label: 'Expanded' }, { value: 'compact', label: 'Compact' }]} />
        </Row>
      </Section>

      <Section title="Navigation">
        <Row label="Default landing page">
          <select value={s.landingPage} onChange={(e) => s.set({ landingPage: e.target.value as LandingPage })} className="h-9 rounded-full border border-line bg-surface-2 px-4 text-sm outline-none focus:border-accent" aria-label="Default landing page">
            <option value="/">Listen (home)</option>
            <option value="/search">Search</option>
            <option value="/library">Your Library</option>
            <option value="/discover">Discover</option>
            <option value="/liked">Liked Songs</option>
            <option value="/recent">Recently Played</option>
          </select>
        </Row>
        <Row label="Navigation links" hint="Listen, Discover, Library and Search sit in the top bar; the rest are under “More”.">
          <div className="flex max-w-sm flex-wrap justify-end gap-1.5">
            {NAV.map((n) => (
              <button key={n.key} onClick={() => s.toggleNav(n.key)} aria-pressed={s.sidebarItems[n.key] !== false} className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors', s.sidebarItems[n.key] !== false ? 'border-accent/50 bg-accent/15' : 'border-line text-muted hover:text-fg')}>
                {n.label}
              </button>
            ))}
          </div>
        </Row>
      </Section>

      <Section title="Playback & audio" description="Spotify streams the audio itself, so some settings can only be changed in Spotify's own apps.">
        <Row label="Output" hint={remote ? `Spotify Connect: ${remote.name}` : output === 'sdk' ? 'This browser (Spotify Web Playback SDK)' : sdkMessage ?? 'Preview mode'}>
          <Button variant="secondary" onClick={() => togglePanel('devices')}>Choose device</Button>
        </Row>
        <Row label="In-browser player status" hint={sdkStatus === 'ready' ? 'Connected. Full-track playback available.' : (sdkMessage ?? 'Connecting…')}>
          <Badge tone={sdkStatus === 'ready' ? 'spotify' : 'warn'}>{sdkStatus.replace('_', ' ')}</Badge>
        </Row>
        <Row label="Playback quality" badge={<SpotifyManaged />} hint="The Web Playback SDK streams at a quality chosen by Spotify for your plan and connection. It can't be changed through the API.">
          <span className="text-xs text-muted">Automatic</span>
        </Row>
        <Row label="Crossfade" badge={<SpotifyManaged />} hint="Crossfade is applied by Spotify clients and isn't exposed to web apps. Set it in the Spotify app for Connect devices.">
          <Toggle checked={false} onChange={() => toast({ title: 'Crossfade is managed by Spotify', description: 'Open Spotify → Settings → Playback to change it.' })} label="Crossfade (unavailable)" />
        </Row>
        <Row label="Volume normalization" badge={<SpotifyManaged />} hint="Loudness normalization is controlled by Spotify, not by Sonora.">
          <Toggle checked={false} onChange={() => toast({ title: 'Normalization is managed by Spotify', description: 'Open Spotify → Settings → Audio quality.' })} label="Volume normalization (unavailable)" />
        </Row>
        <Row label="Sleep timer" hint="Fades the volume gradually, then pauses.">
          <Button variant="secondary" onClick={() => useUI.getState().setSleepMenu(true)}>Set timer</Button>
        </Row>
      </Section>

      <Section id="lyrics" title="Lyrics" description="Spotify's public Web API doesn't include lyrics. Connect a lyrics source you are licensed to use.">
        <Row label="Provider">
          <Segmented layoutId="lyr" value={s.lyrics.provider} onChange={(provider) => s.set({ lyrics: { ...s.lyrics, provider } })} options={[{ value: 'local', label: 'Imported LRC' }, { value: 'endpoint', label: 'Custom endpoint' }, { value: 'none', label: 'Off' }]} />
        </Row>
        <Row label="Imported lyric files" hint="Import .lrc files from the Lyrics panel while a song plays. They are stored in this browser.">
          <span className="text-sm tabular-nums text-muted">{localLyricsCount()} songs</span>
        </Row>
        {s.lyrics.provider === 'endpoint' && (
          <div className="py-3.5">
            <label htmlFor="lyr-ep" className="text-sm font-medium">Endpoint URL template</label>
            <p className="mt-0.5 text-xs text-muted">
              Placeholders: <code>{'{title}'}</code> <code>{'{artist}'}</code> <code>{'{album}'}</code> <code>{'{duration}'}</code> (seconds) <code>{'{isrc}'}</code> <code>{'{id}'}</code>. Must return JSON with <code>syncedLyrics</code> (LRC) or <code>plainLyrics</code>, and allow CORS.
            </p>
            <div className="mt-2 flex gap-2">
              <input id="lyr-ep" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://lyrics.example.com/get?isrc={isrc}&title={title}&artist={artist}" className="h-10 flex-1 rounded-full border border-line bg-surface-2 px-4 font-mono text-xs outline-none focus:border-accent" />
              <Button onClick={() => { s.set({ lyrics: { ...s.lyrics, endpoint: endpoint.trim() } }); toast({ title: 'Lyrics endpoint saved', tone: 'success' }) }}>Save</Button>
            </div>
          </div>
        )}
      </Section>

      <Section id="assistant" title="Music assistant" description="The Ask mode on Home works out of the box. For free-form chat, use the Claude assistant on your own Claude plan, or add an API key.">
        <Row label="Claude assistant (no credits)" hint="Chats with Claude Opus 5.5 using your claude.ai plan, then hands the songs to Sonora with “Play in Sonora”.">
          <a href={ASSISTANT_URL} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-full bg-accent px-5 text-sm font-semibold text-white">Open assistant</a>
        </Row>
        <div className="py-3.5">
          <label htmlFor="ai-key" className="text-sm font-medium">Anthropic API key (optional, uses API credits)</label>
          <p className="mt-0.5 text-xs text-muted">
            Stored only in this browser and sent only to Anthropic. Anyone with access to this browser could read it, so use a key with a spending limit. Get one at console.anthropic.com.
          </p>
          <div className="mt-2 flex gap-2">
            <input id="ai-key" type="password" autoComplete="off" value={aiKey} onChange={(e) => setAiKey(e.target.value)} placeholder="sk-ant-…" className="h-10 flex-1 rounded-full border border-line bg-surface-2 px-4 font-mono text-xs outline-none focus:border-accent" />
            <Button onClick={() => { s.set({ aiKey: aiKey.trim() }); toast({ title: aiKey.trim() ? 'Claude connected' : 'API key removed', tone: 'success' }) }}>Save</Button>
            {s.aiKey && <Button variant="ghost" onClick={() => { setAiKey(''); s.set({ aiKey: '' }) }}>Remove</Button>}
          </div>
        </div>
        <Row label="Claude model" hint="Haiku is fastest and cheapest; Sonnet is smarter.">
          <select value={s.aiModel} onChange={(e) => s.set({ aiModel: e.target.value })} className="h-9 rounded-full border border-line bg-surface-2 px-4 text-sm outline-none focus:border-accent" aria-label="Claude model">
            <option value="claude-haiku-5-5">Claude Haiku 5.5</option>
            <option value="claude-sonnet-5-5">Claude Sonnet 5.5</option>
          </select>
        </Row>
      </Section>

      <Section id="weather" title="Weather on Home" description="Used for the daily briefing and the weather song. Forecasts come from Open-Meteo; your place name is looked up with BigDataCloud.">
        <Row label="Location" hint={s.weatherCity ? `City: ${s.weatherCity.name}` : s.useGeolocation ? 'Using your device location' : 'Not set'}>
          <div className="flex gap-2">
            {(s.weatherCity || s.useGeolocation) && <Button variant="ghost" onClick={() => s.set({ weatherCity: null, useGeolocation: false })}>Forget location</Button>}
          </div>
        </Row>
      </Section>

      <Section id="standby" title="Standby" description="A full-screen clock, weather and now-playing display for a bedside table or a spare screen.">
        <Row label="Open Standby" hint="Also from the alarm-clock button in the player, or Ctrl/⌘ K.">
          <Button variant="secondary" onClick={openStandby}>Open now</Button>
        </Row>
        <Row label="Start automatically" hint="Opens Standby when music is playing and you haven’t touched Sonora for a while.">
          <select value={s.standbyAfter} onChange={(e) => s.set({ standbyAfter: Number(e.target.value) })} className="h-9 rounded-full border border-line bg-surface-2 px-4 text-sm outline-none focus:border-accent" aria-label="Start Standby automatically">
            <option value={0}>Off</option>
            <option value={2}>After 2 minutes</option>
            <option value={5}>After 5 minutes</option>
            <option value={10}>After 10 minutes</option>
          </select>
        </Row>
        <Row label="Night mode" hint="Dims Standby and warms its colours, easier on the eyes in the dark.">
          <Toggle checked={s.standbyNight} onChange={(v) => s.set({ standbyNight: v })} label="Standby night mode" />
        </Row>
      </Section>

      <Section id="shortcuts" title="Keyboard shortcuts">
        <Row label="Enable shortcuts" hint="Shortcuts never fire while you're typing in a text field.">
          <Toggle checked={s.shortcutsEnabled} onChange={(v) => s.set({ shortcutsEnabled: v })} label="Enable shortcuts" />
        </Row>
        <div className="grid gap-x-8 gap-y-2 py-4 sm:grid-cols-2">
          {SHORTCUTS.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between text-sm">
              <span className="text-muted">{d}</span>
              <kbd className="rounded-md border border-line bg-surface-2 px-2 py-0.5 font-mono text-xs">{k}</kbd>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Data">
        <Row label="Local listening history" hint={`${entries.length.toLocaleString()} plays recorded in this browser. Used for estimated statistics only.`}>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={exportHistory} disabled={!entries.length}><Download className="h-4 w-4" /> Export</Button>
            <Button variant="danger" disabled={!entries.length} onClick={() => { if (confirm('Delete all locally recorded listening history?')) { clearHistory(); toast({ title: 'History cleared', tone: 'success' }) } }}><Trash2 className="h-4 w-4" /> Clear</Button>
          </div>
        </Row>
        <Row label="Search history" hint={`${s.searchHistory.length} recent searches`}>
          <Button variant="secondary" disabled={!s.searchHistory.length} onClick={s.clearSearchHistory}>Clear</Button>
        </Row>
      </Section>

      <Section title="Spotify account">
        <div className="flex items-center gap-4 py-4">
          <Artwork src={pickImage(user?.images, 128)} alt="" className="h-14 w-14" rounded="rounded-full" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{user?.display_name ?? 'Spotify user'}</p>
            <p className="truncate text-xs text-muted">Client ID {getClientId().slice(0, 6)}…</p>
          </div>
          <a href="https://www.spotify.com/account/apps/" target="_blank" rel="noreferrer" className="hidden items-center gap-1 text-xs font-semibold text-muted hover:text-fg sm:inline-flex">
            Manage app access <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <Row label="Log out" hint="Removes Spotify tokens from this browser. Your settings and local history are kept.">
          <Button variant="danger" onClick={logout}><LogOut className="h-4 w-4" /> Log out</Button>
        </Row>
      </Section>
      <p className="pb-6 text-center text-xs text-subtle">Sonora · Built on the Spotify Web API. Not affiliated with Spotify.</p>
    </div>
  )
}
