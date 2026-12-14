# Sonora — Premium Web Music Player

A dark, fluid, artwork-driven music player for the Spotify Web API.
Built with React 19 + TypeScript (strict), Vite, Tailwind CSS v4, Framer Motion, Zustand, React Router and Lucide.

## Quick start

1. **Create a Spotify app** at <https://developer.spotify.com/dashboard>.
   - Add the Redirect URI `http://127.0.0.1:5173/callback` (Spotify rejects `localhost`; use the loopback IP).
   - Tick **Web API** and **Web Playback SDK**.
   - Under *User Management*, add the Spotify accounts that will use the app (Personal tier apps are allow-list only).
2. Install and run:
   ```bash
   npm install
   cp .env.example .env        # optional: put your Client ID here
   npm run dev                 # http://127.0.0.1:5173
   ```
   If you don't set `VITE_SPOTIFY_CLIENT_ID`, the login screen asks for the Client ID and stores it in the browser.
3. `npm run build` produces a static `dist/` for any static host. Register your production `https://…/callback` URI in Spotify and set `VITE_SPOTIFY_REDIRECT_URI`. Configure the host to serve `index.html` for unknown paths (SPA fallback).

No client secret is used anywhere. Authentication is OAuth 2.0 Authorization Code + PKCE.

## Playback model

Sonora keeps its own queue, so you can reorder, remove, clear and save it. Spotify's API can only *append* to its queue. Sonora plays one track at a time on one of three outputs:

| Output | When | Notes |
|---|---|---|
| **This browser** (Web Playback SDK) | Premium + desktop browser with EME | Full tracks |
| **Spotify Connect device** | Premium; pick from the *Devices* menu | Phone, desktop app, speakers; good fallback on mobile, where Spotify doesn't support the SDK |
| **Preview** | No Premium / SDK unavailable | 30-second previews only where Spotify still provides a `preview_url` (often absent now). A badge shows preview mode; unavailable tracks show a clear message. |

Media keys and lock-screen controls work through the Media Session API.

## Spotify platform limits this build respects (as of Dec 2026)

- **Personal tier (formerly Development Mode)** apps lost several endpoints in Feb 2026. Sonora works around them:
  - *New releases*: `search?q=tag:new` instead of `/browse/new-releases`
  - *Artist popular tracks*: search filtered by artist instead of `/artists/{id}/top-tracks`
  - *Library*: unified `/me/library` (save/remove/contains) for tracks, albums, artists and playlists
  - *Playlists*: `/playlists/{id}/items` and `POST /me/playlists`; both `items/item` and legacy `tracks/track` response shapes are handled
  - *Search*: max 10 results per request, so "Load more" pages through
- Recommendations, related artists and audio features were deprecated in 2024 and are **not used**. Mood mixes and smart playlists are built from catalogue search with genre filters.
- Rate limiting (HTTP 429) is retried using `Retry-After`. Expired tokens refresh automatically (single-flight), and failed refresh logs you out cleanly.

## Lyrics

Spotify's public API has **no lyrics**. Sonora includes:
- **Import .lrc** from the lyrics panel. Files are stored locally per track, with synced highlighting, click-to-seek, auto-follow that pauses while you scroll, and a compact mode.
- **Custom endpoint** (Settings → Lyrics) for a provider you're licensed to use. URL template with `{title} {artist} {album} {duration} {isrc} {id}`; it must return JSON `{ syncedLyrics | plainLyrics }` with CORS enabled.

## Statistics

The *Spotify* badge marks data from your account (top artists/tracks, genres, recent plays). The *Estimated* badge marks data that Sonora records locally while you listen (listening time, weekly overview, recently discovered artists). History is exportable and clearable in Settings.

## Keyboard shortcuts

Space play/pause · Ctrl/⌘+K search · Ctrl/⌘+→/← next/previous · M mute · L like · Q queue · F full-screen · Esc close overlay · `/` focus search on the Search page. Shortcuts are disabled while typing.

## Project structure

```
src/
  lib/spotify/      auth (PKCE), client (cache, refresh, 429), api endpoints, types
  lib/              color extraction, lyrics (LRC parser/providers), utils
  store/            zustand: player (engine + queue), settings, ui, library, history, auth
  hooks/            data fetching, theme/shortcut effects, playback frame helpers
  components/       layout (shell, sidebar, mobile nav), player (bar, now playing, panels), ui
  pages/            Home, Search, Library/Liked/Recent, Playlist/Album/Artist, Discover/Mood,
                    Stats, Smart Playlists, Settings, Auth
```

## Known constraints

- Crossfade, normalization and streaming quality are controlled by Spotify clients, not the Web API. Settings labels them "Handled by Spotify".
- The visualizer is ambient (procedural). Spotify's DRM-protected stream can't be analysed in the browser.
- Global "trending searches" need an external data source. Sonora shows trends from your own local listening instead, and labels them as such.
- Tokens are kept in `localStorage` so sessions survive reloads. For a hardened deployment, add a strict CSP (allow `api.spotify.com`, `accounts.spotify.com`, `sdk.scdn.co`, `i.scdn.co`, `p.scdn.co`).
