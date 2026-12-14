import type { Family } from './engine'

// Checked in this order, so "indie rock" lands on rock and "dance pop" on electronic.
const RULES: [Family, string[]][] = [
  ['hiphop', ['hip hop', 'hip-hop', 'rap', 'trap', 'drill', 'grime', 'boom bap', 'phonk']],
  ['rock', ['rock', 'metal', 'punk', 'grunge', 'emo', 'hardcore', 'screamo', 'garage rock']],
  ['electronic', ['edm', 'house', 'techno', 'trance', 'electro', 'dubstep', 'drum and bass', 'dnb', 'synthwave', 'electronic', 'dance', 'hardstyle', 'disco', 'garage', 'bass music', 'eurodance']],
  ['jazz', ['jazz', 'soul', 'blues', 'r&b', 'rnb', 'funk', 'gospel', 'swing', 'bossa', 'motown']],
  ['ambient', ['ambient', 'classical', 'lo-fi', 'lofi', 'chill', 'acoustic', 'folk', 'piano', 'new age', 'orchestral', 'sleep', 'instrumental', 'neo-classical', 'soundtrack', 'meditation']],
  ['pop', ['pop', 'indie', 'singer-songwriter', 'k-pop', 'j-pop']],
]

// Sonora's own mood mixes, for tracks whose artists carry no genre data.
const MOOD_FAMILY: Record<string, Family> = {
  focus: 'ambient',
  relax: 'ambient',
  chill: 'ambient',
  energy: 'electronic',
  workout: 'hiphop',
  'late-night': 'jazz',
  romantic: 'jazz',
  driving: 'rock',
}

export interface GenreMatch {
  family: Family
  /** The genre string that decided the match, if any. */
  genre: string | null
  source: 'artist' | 'mood' | 'default'
}

export function matchGenre(genres: string[], contextPath?: string | null): GenreMatch {
  const tally = new Map<Family, number>()
  let first: { family: Family; genre: string } | null = null
  genres.forEach((g, i) => {
    const lower = g.toLowerCase()
    const rule = RULES.find(([, words]) => words.some((w) => lower.includes(w)))
    if (!rule) return
    // earlier genres on an artist are usually the most representative
    tally.set(rule[0], (tally.get(rule[0]) ?? 0) + (genres.length - i))
    if (!first) first = { family: rule[0], genre: g }
  })
  if (tally.size) {
    const family = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]![0]
    const genre = genres.find((g) => RULES.find(([f]) => f === family)![1].some((w) => g.toLowerCase().includes(w))) ?? (first as { genre: string } | null)?.genre ?? null
    return { family, genre, source: 'artist' }
  }
  const mood = contextPath?.match(/^\/discover\/([\w-]+)/)?.[1]
  if (mood && MOOD_FAMILY[mood]) return { family: MOOD_FAMILY[mood], genre: `${mood.replace('-', ' ')} mix`, source: 'mood' }
  return { family: 'pop', genre: null, source: 'default' }
}
