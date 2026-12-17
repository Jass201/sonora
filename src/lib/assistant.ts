/**
 * Sonora's music assistant.
 *  - Built in: understands moods, activities, genres, decades, "instrumental" and "like <artist>",
 *    then turns that into Spotify searches. Works for everyone, no setup.
 *  - Optional: with the user's own Anthropic API key (stored only in their browser), Claude
 *    interprets free-form requests and plans the searches instead.
 */
import * as api from './spotify/api'
import type { Track } from './spotify/types'
import { blockedArtists, radioFor } from './recommend'
import { MOODS, moodTracks } from '@/pages/Discover'
import { shuffleArray } from './utils'

export interface Plan {
  reply: string
  title: string
  queries: string[]
  mood?: string
  like?: string
  /** Specific songs, played in this order (from the Sonora Assistant in Claude). */
  songs?: { title: string; artist: string }[]
}

/** The Sonora Assistant page in Claude: chats on the user's own Claude plan, no API key needed. */
export const ASSISTANT_URL = 'https://claude.ai/artifact/PLMmF3wy4qV3yLHYPg1e7C'

// ---------- plans carried in a link: /ask?p=<base64url JSON> ----------
export function decodePlan(p: string): Plan {
  const json = decodeURIComponent(escape(atob(p.replace(/-/g, '+').replace(/_/g, '/'))))
  const raw = JSON.parse(json) as Partial<Plan>
  const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '')
  const songs = Array.isArray(raw.songs)
    ? raw.songs
        .filter((x): x is { title: string; artist: string } => Boolean(x && typeof x.title === 'string'))
        .slice(0, 40)
        .map((x) => ({ title: str(x.title, 120), artist: str(x.artist, 120) }))
    : []
  const queries = Array.isArray(raw.queries) ? raw.queries.filter((q) => typeof q === 'string').slice(0, 6).map((q) => str(q, 120)) : []
  if (!songs.length && !queries.length && !raw.like) throw new Error('This link has no music in it.')
  return { reply: str(raw.reply, 600), title: str(raw.title, 80) || 'From Sonora Assistant', queries, songs, like: str(raw.like, 80) || undefined, mood: MOODS.some((m) => m.id === raw.mood) ? raw.mood : undefined }
}

export interface Turn {
  role: 'user' | 'assistant'
  text: string
}

const GENRES = ['hip hop', 'rap', 'trap', 'drill', 'rock', 'metal', 'metalcore', 'punk', 'emo', 'grunge', 'jazz', 'soul', 'r&b', 'blues', 'funk', 'disco', 'house', 'techno', 'trance', 'edm', 'drum and bass', 'dubstep', 'synthwave', 'lo-fi', 'lofi', 'ambient', 'classical', 'piano', 'folk', 'country', 'indie', 'pop', 'k-pop', 'reggae', 'latin', 'reggaeton', 'afrobeats', 'gospel', 'shoegaze', 'hyperpop', 'phonk', 'bossa nova']
const MOOD_WORDS: [RegExp, string, string][] = [
  [/\b(study|studying|focus|concentrat|work(ing)? on|coding|reading|homework)\b/, 'focus', 'focused'],
  [/\b(relax|calm|unwind|chill(ed)? out|sleep|bed ?time|cosy|cozy|soft)\b/, 'relax', 'calm'],
  [/\b(chill|lazy|sunday|easy)\b/, 'chill', 'laid-back'],
  [/\b(gym|workout|work out|run|running|lifting|training|cardio)\b/, 'workout', 'high-energy'],
  [/\b(party|dance|hype|pump|energy|energetic|upbeat|banger)\b/, 'energy', 'upbeat'],
  [/\b(drive|driving|road ?trip|car)\b/, 'driving', 'open-road'],
  [/\b(romantic|date|love|valentine)\b/, 'romantic', 'romantic'],
  [/\b(night|late|midnight|3 ?am|after hours)\b/, 'late-night', 'late-night'],
]
const FEELINGS: [RegExp, string, string][] = [
  [/\b(sad|melanchol|heartbreak|cry|lonely|blue)\b/, 'sad songs', 'bittersweet'],
  [/\b(happy|good mood|feel good|sunny|cheerful)\b/, 'feel good', 'feel-good'],
  [/\b(angry|rage|aggressive)\b/, 'rage', 'heavy'],
  [/\b(rain|rainy|storm)\b/, 'rainy day', 'rainy-day'],
  [/\b(christmas|xmas|holiday)\b/, 'christmas', 'festive'],
  [/\b(summer|beach)\b/, 'summer', 'summery'],
  [/\b(winter|snow)\b/, 'winter', 'wintry'],
]

const FOR: Record<string, string> = { focus: 'focusing', relax: 'winding down', chill: 'taking it easy', energy: 'a boost', workout: 'the gym', driving: 'the road', romantic: 'date night', 'late-night': 'the late hours' }

function decade(text: string): { range: string; label: string } | null {
  const m = text.match(/\b(?:(19|20)?(\d)0)'?s\b/)
  if (!m) return null
  const d = Number(m[2])
  const century = m[1] ? Number(m[1]) * 100 : d >= 5 ? 1900 : 2000
  const start = century + d * 10
  return { range: `year:${start}-${start + 9}`, label: `${start}s` }
}

/** Built-in interpreter: no network, no key. */
export function interpret(input: string): Plan {
  const text = input.toLowerCase()
  const like = input.match(/(?:like|similar to|sounds? like|fans? of|in the style of|vibes? of)\s+(.+?)(?:[.!?,]|$| but | for | from )/i)?.[1]?.trim()
  const dec = decade(text)
  const genres = GENRES.filter((g) => new RegExp(`\\b${g.replace(/[&]/g, '\\&')}\\b`).test(text)).slice(0, 2)
  const mood = MOOD_WORDS.find(([re]) => re.test(text))
  const feeling = FEELINGS.find(([re]) => re.test(text))
  const instrumental = /\b(instrumental|no vocals|without vocals|no lyrics|without lyrics)\b/.test(text)

  const year = dec ? ` ${dec.range}` : ''
  const queries: string[] = []
  genres.forEach((g) => queries.push(`genre:"${g === 'lofi' ? 'lo-fi' : g}"${year}`))
  if (feeling) queries.push(`${feeling[1]}${year}`)
  if (instrumental) queries.push(`instrumental${genres[0] ? ` genre:"${genres[0]}"` : ''}${year}`)
  if (dec && !genres.length) queries.push(`${dec.range}`, `hits ${dec.range}`)

  const upbeat = /\b(upbeat|energetic|hype)\b/.test(text) && mood?.[1] === 'workout' ? 'upbeat' : null
  const describe = [upbeat ?? mood?.[2] ?? feeling?.[2], dec?.label, genres.join(' & '), instrumental ? 'instrumental' : ''].filter(Boolean).join(' ')
  let reply: string
  let title: string
  if (like) {
    reply = `Here's a set that sounds like ${like}${describe ? ` — kept ${describe}` : ''}. I started from what ${like}'s fans put in their playlists.`
    title = `Like ${like}`
  } else if (describe) {
    reply = `Here's some ${describe} music${mood ? ` for ${FOR[mood[1]] ?? mood[1]}` : ''}. Tell me if you want it slower, louder or from another era.`
    title = describe.charAt(0).toUpperCase() + describe.slice(1)
  } else {
    queries.push(input.trim())
    reply = `I searched Spotify for “${input.trim()}”. You can also ask for a mood, a genre, a decade or “songs like” an artist.`
    title = input.trim()
  }
  return { reply, title, queries, mood: mood?.[1], like }
}

/** Optional: Claude plans the request. Falls back to the built-in interpreter on any problem. */
export async function interpretWithClaude(input: string, history: Turn[], key: string, model: string, context: string): Promise<Plan> {
  const system = `You are the music assistant inside Sonora, a Spotify web player. Help the user find music.
Respond ONLY with a JSON object, no prose around it:
{"reply": "<1-2 friendly sentences to the user>", "title": "<short playlist title>", "queries": ["<up to 4 Spotify track search queries>"], "like": "<artist name if they want music similar to an artist, else omit>", "mood": "<one of: focus, relax, chill, energy, workout, driving, romantic, late-night, or omit>"}
Spotify search supports filters like genre:"lo-fi", year:1990-1999, artist:"Name". Prefer specific queries. Never invent track IDs.
What you know about the user: ${context}`
  const messages = [...history.slice(-8).map((t) => ({ role: t.role, content: t.text })), { role: 'user' as const, content: input }]
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({ model, max_tokens: 500, system, messages }),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new Error(res.status === 401 ? 'Your Anthropic API key was rejected.' : body?.error?.message ?? `Claude request failed (${res.status}).`)
  }
  const json = (await res.json()) as { content: { type: string; text?: string }[] }
  const text = json.content.find((c) => c.type === 'text')?.text ?? ''
  const raw = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  const plan = JSON.parse(raw) as Partial<Plan>
  if (!plan.reply || !Array.isArray(plan.queries)) throw new Error('Claude returned an unexpected answer.')
  return { reply: plan.reply, title: plan.title || 'Picked for you', queries: plan.queries.slice(0, 4).map(String), like: plan.like || undefined, mood: MOODS.some((m) => m.id === plan.mood) ? plan.mood : undefined }
}

/** Turn a plan into playable tracks. */
export async function resolve(plan: Plan): Promise<Track[]> {
  const blocked = blockedArtists()
  const out: Track[] = []
  if (plan.songs?.length) {
    // look up each named song; keep the assistant's order
    const found = await Promise.all(
      plan.songs.map(async (song) => {
        const exact = await api.search(`track:"${song.title}"${song.artist ? ` artist:"${song.artist}"` : ''}`, ['track']).catch(() => null)
        const hit = exact?.tracks?.items.find(Boolean)
        if (hit) return hit
        const loose = await api.search(`${song.title} ${song.artist}`, ['track']).catch(() => null)
        return loose?.tracks?.items.find(Boolean) ?? null
      }),
    )
    out.push(...found.filter((t): t is Track => Boolean(t)))
  }
  if (plan.like) {
    const r = await api.search(plan.like, ['artist'])
    const artist = r.artists?.items.find(Boolean)
    if (artist) {
      const seed = (await api.getArtistTracks(artist, 1))[0]
      if (seed) out.push(...(await radioFor(seed).catch(() => [] as Track[])).slice(0, 18))
    }
  }
  const mood = MOODS.find((m) => m.id === plan.mood)
  const [moodList, searched] = await Promise.all([
    mood && !plan.queries.length && !plan.songs?.length ? moodTracks(mood, 20).catch(() => [] as Track[]) : Promise.resolve([] as Track[]),
    plan.queries.length ? api.searchMany<Track>(plan.queries, (r) => r.tracks?.items, 'track') : Promise.resolve([] as Track[]),
  ])
  out.push(...(plan.songs?.length ? searched : shuffleArray(searched)), ...moodList)
  const tracks = api.dedupeTracks(out.filter((t) => t && !t.artists.some((a) => blocked.has(a.id))))
  if (!tracks.length) throw new Error('I couldn’t find anything for that. Try different words?')
  return tracks.slice(0, plan.songs?.length ? 40 : 24)
}
