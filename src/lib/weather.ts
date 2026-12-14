/**
 * Today's weather from Open-Meteo (free, no API key, CORS-enabled), and the music that fits it.
 * Location comes from the browser (with permission) or a city the user types.
 */
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Sun } from 'lucide-react'
import { search } from './spotify/api'
import type { Track } from './spotify/types'

export interface Place {
  name: string
  lat: number
  lon: number
}

export interface Weather {
  place: string
  temp: number
  feels: number
  high: number
  low: number
  wind: number
  code: number
  isDay: boolean
  kind: Kind
}

export type Kind = 'sunny' | 'clear-night' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm'

export const KIND: Record<Kind, { label: string; icon: typeof Sun; mood: string; vibe: string; queries: string[] }> = {
  sunny: { label: 'sunny', icon: Sun, mood: 'energy', vibe: 'something bright', queries: ['sunshine', 'summer', 'sun'] },
  'clear-night': { label: 'clear', icon: Moon, mood: 'late-night', vibe: 'something for a starry night', queries: ['stars', 'moonlight', 'midnight'] },
  partly: { label: 'partly cloudy', icon: CloudSun, mood: 'chill', vibe: 'something easygoing', queries: ['easy', 'sunday', 'daydream'] },
  cloudy: { label: 'cloudy', icon: Cloud, mood: 'relax', vibe: 'something mellow', queries: ['grey sky', 'clouds', 'overcast'] },
  fog: { label: 'foggy', icon: CloudFog, mood: 'focus', vibe: 'something dreamy', queries: ['fog', 'haze', 'dream'] },
  drizzle: { label: 'drizzly', icon: CloudDrizzle, mood: 'focus', vibe: 'something soft', queries: ['drizzle', 'rainy day', 'rain'] },
  rain: { label: 'rainy', icon: CloudRain, mood: 'relax', vibe: 'something cosy', queries: ['rain', 'rainy day', 'umbrella'] },
  snow: { label: 'snowy', icon: CloudSnow, mood: 'relax', vibe: 'something warm', queries: ['snow', 'winter', 'snowflake'] },
  storm: { label: 'stormy', icon: CloudLightning, mood: 'late-night', vibe: 'something dramatic', queries: ['thunder', 'storm', 'lightning'] },
}

function kindOf(code: number, isDay: boolean): Kind {
  if (code === 0 || code === 1) return isDay ? 'sunny' : 'clear-night'
  if (code === 2) return isDay ? 'partly' : 'clear-night'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'storm'
  return 'cloudy'
}
export const nightIcon = CloudMoon

export function browserLocation(timeout = 8000): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Location is not available in this browser.'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? 'Location permission was declined.' : 'Could not find your location.')),
      { timeout, maximumAge: 30 * 60_000 },
    )
  })
}

export async function geolocationGranted(): Promise<boolean> {
  try {
    const s = await navigator.permissions.query({ name: 'geolocation' as PermissionName })
    return s.state === 'granted'
  } catch {
    return false
  }
}

export async function findCity(name: string): Promise<Place> {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&format=json`)
  if (!res.ok) throw new Error('City lookup failed.')
  const json = (await res.json()) as { results?: { name: string; latitude: number; longitude: number; country_code?: string }[] }
  const r = json.results?.[0]
  if (!r) throw new Error(`Couldn't find “${name}”.`)
  return { name: r.name, lat: r.latitude, lon: r.longitude }
}

async function placeName(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`)
    const j = (await res.json()) as { city?: string; locality?: string }
    return j.city || j.locality || 'your area'
  } catch {
    return 'your area'
  }
}

const cache = new Map<string, { at: number; w: Weather }>()

export async function getWeather(lat: number, lon: number, name?: string): Promise<Weather> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < 20 * 60_000) return hit.w
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`
  const [res, place] = await Promise.all([fetch(url), name ? Promise.resolve(name) : placeName(lat, lon)])
  if (!res.ok) throw new Error('Weather service unavailable.')
  const j = (await res.json()) as {
    current: { temperature_2m: number; apparent_temperature: number; weather_code: number; is_day: number; wind_speed_10m: number }
    daily: { temperature_2m_max: number[]; temperature_2m_min: number[] }
  }
  const isDay = j.current.is_day === 1
  const w: Weather = {
    place,
    temp: Math.round(j.current.temperature_2m),
    feels: Math.round(j.current.apparent_temperature),
    high: Math.round(j.daily.temperature_2m_max[0] ?? j.current.temperature_2m),
    low: Math.round(j.daily.temperature_2m_min[0] ?? j.current.temperature_2m),
    wind: Math.round(j.current.wind_speed_10m),
    code: j.current.weather_code,
    isDay,
    kind: kindOf(j.current.weather_code, isDay),
  }
  cache.set(key, { at: Date.now(), w })
  return w
}

/** One song for today's weather: a popular track with the weather in its title, varying by day. */
export async function weatherSong(kind: Kind): Promise<Track | null> {
  const qs = KIND[kind].queries
  const day = Math.floor(Date.now() / 864e5)
  const q = qs[day % qs.length]!
  const r = await search(q, ['track'])
  const tracks = (r.tracks?.items ?? []).filter((t) => t && t.album?.images?.length)
  if (!tracks.length) return null
  return tracks[day % Math.min(5, tracks.length)] ?? tracks[0]!
}
