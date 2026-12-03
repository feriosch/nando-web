import { ApiError } from '../../core/api/client'

// The types below mirror nando-server's internal/music/API.md.

export type Language = 'en' | 'ja' | 'es'
export type Kind = 'classic' | 'trending'
export type Crowd = 'japanese' | 'international' | 'both'
export type Progress = 'suggested' | 'learning' | 'chorus' | 'full' | 'skipped'
export type SkipReason = 'not_my_vibe' | 'too_hard' | 'nobody_sings' | 'other'

// Whether a Song is on DAM and on JOYSOUND: null while unchecked.
export type KaraokeAvailability = { dam: boolean | null; joysound: boolean | null }

// A Song's links, each null for none. spotifyTrackId is the bare ID of its Spotify track.
export type SongLinks = { spotifyTrackId: string | null; youtubeUrl: string | null; geniusUrl: string | null }

// One chorus line, or the verse highlight, pointed to by a short quote, and what it means.
export type NoteLine = { quote: string; meaning: string }

// The Song Notes: the Music Assistant's own words about a Song, never its lyrics.
export type SongNotes = { gist: string; chorus: NoteLine[]; verse: NoteLine | null; japanese: string | null }

// Why the Owner skipped a Song, while it is Skipped.
export type Skip = { reason: SkipReason | null; note: string; askedAt: string | null }

// A Song as the lists answer it, without its Song Notes.
export type SongSummary = {
  id: string
  title: string
  titleReading: string | null
  artist: string
  language: Language
  kind: Kind
  crowd: Crowd
  progress: Progress
  links: SongLinks
  karaoke: KaraokeAvailability
}

// The whole Song, from GET /api/music/songs/{id} and every tap.
export type Song = SongSummary & {
  notes: SongNotes
  skip: Skip | null
  source: 'hunt' | 'owner'
  huntId: string | null
  addedAt: string
  progressAt: string
  decidedAt: string | null
}

// The Music Home Card, from GET /api/music/home-card. nextHunt is an RFC 3339 time in UTC, null while
// Song Hunts are off or Learning holds them back.
export type MusicHomeCard = { suggested: number; learning: number; karaoke: number; nextHunt: string | null }

// The Karaoke List, from GET /api/music/karaoke: every language is there, [] when it has none.
export type KaraokeList = Record<Language, SongSummary[]>

// Whose Songs the Karaoke List shows: every one, or a Crowd's with the Both-Crowd Songs.
export type CrowdFilter = 'all' | 'japanese' | 'international'

// The languages in the order the Karaoke List shows them.
export const languageOrder: Language[] = ['en', 'ja', 'es']

// Music's settings, from GET /api/music/settings.
export type MusicSettings = {
  learningLimit: number
  mixTargets: { languages: Record<Language, number>; classicShare: number }
  tasteProfile: { text: string; updatedAt: string | null }
  songHunt: { enabled: boolean; cadence: 'weekly' | 'fortnightly'; weekday: string; time: string }
  spotify: {
    connected: boolean
    connectedAt: string | null
    lastSync: { at: string; ok: boolean; error: string } | null
  }
}

// What the Owner decides for a Suggested Song: Keep, Already know it, or Skip with a Skip Reason.
export type Decision = { decision: 'keep' } | { decision: 'known' } | { decision: 'skip'; skipReason: SkipReason }

// The Progress a kept Song moves between.
export type KeptProgress = 'learning' | 'chorus' | 'full'

export const musicKey = ['music']
export const homeCardKey = ['music', 'home-card']
export const inboxKey = ['music', 'inbox']
export const learningKey = ['music', 'learning']
export const settingsKey = ['music', 'settings']
// The Karaoke List for a Crowd filter: every Crowd's Songs for 'all'.
export const karaokeKey = (crowd: CrowdFilter) => ['music', 'karaoke', crowd]
export const songKey = (id: string) => ['music', 'songs', id]

const languageNames: Record<Language, string> = { en: 'English', ja: 'Japanese', es: 'Spanish' }
const languageFlags: Record<Language, string> = { en: '🇺🇸', ja: '🇯🇵', es: '🇲🇽' }

// A Song's language for the Owner to read, such as "Japanese".
export function languageName(language: Language): string {
  return languageNames[language]
}

// A Song's language as a flag, such as 🇯🇵.
export function languageFlag(language: Language): string {
  return languageFlags[language]
}

const crowds: Record<Crowd, { badge: string; name: string }> = {
  japanese: { badge: '🇯🇵', name: 'Japanese crowd' },
  international: { badge: '🌍', name: 'International crowd' },
  both: { badge: '🤝', name: 'Both crowds' },
}

// A Crowd's badge, such as 🤝, and its name, such as "Both crowds".
export function crowdBadge(crowd: Crowd): { badge: string; name: string } {
  return crowds[crowd]
}

// Classic or Trending.
export function kindName(kind: Kind): string {
  return kind === 'classic' ? 'Classic' : 'Trending'
}

const skipReasons: Record<SkipReason, string> = {
  not_my_vibe: 'Not my vibe',
  too_hard: 'Too hard to sing',
  nobody_sings: 'Nobody sings this',
  other: 'Other',
}

// The Skip Reasons, in the order the Skip sheet offers them.
export const skipReasonOrder: SkipReason[] = ['not_my_vibe', 'too_hard', 'nobody_sings', 'other']

// A Skip Reason for the Owner to read, such as "Too hard to sing".
export function skipReasonName(reason: SkipReason): string {
  return skipReasons[reason]
}

// A Spotify track's page, which the iPhone opens in the Spotify app.
export function spotifyUrl(trackId: string): string {
  return `https://open.spotify.com/track/${trackId}`
}

// A time in the Owner Time Zone, such as "Thu 10 Dec, 20:00".
export function ownerTime(at: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(at))
}

// A day in the Owner Time Zone, such as "1 Dec 2026".
export function ownerDay(at: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(at))
}

// Why a tap on `title` didn't go through: a Song that changed meanwhile (409), or the server's own
// message, or the connection.
export function tapProblem(error: unknown, title: string): string {
  if (error instanceof ApiError && error.status === 409) return `“${title}” changed meanwhile, so nothing was saved. It's up to date again.`
  if (error instanceof ApiError && error.detail) return `Couldn't save “${title}”: ${error.detail}`
  if (error instanceof ApiError) return `Couldn't save “${title}”.`
  return `Couldn't save “${title}”. Check the connection.`
}
