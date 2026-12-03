import type { ReactNode } from 'react'
import { Icon } from '../../core/ui/Icon'
import { spotifyUrl, type SongLinks } from './music'

// A Song's links as icon buttons, never bare URLs: Spotify, YouTube and Genius, each only when the
// Song has it, each opening outside Nando (the iPhone opens Spotify and YouTube in their apps).
export function LinkButtons({ links }: { links: SongLinks }) {
  const buttons: { name: string; href: string; mark: ReactNode }[] = []
  if (links.spotifyTrackId) buttons.push({ name: 'Spotify', href: spotifyUrl(links.spotifyTrackId), mark: <SpotifyMark /> })
  if (links.youtubeUrl) buttons.push({ name: 'YouTube', href: links.youtubeUrl, mark: <YouTubeMark /> })
  if (links.geniusUrl) buttons.push({ name: 'Genius', href: links.geniusUrl, mark: <GeniusMark /> })
  if (buttons.length === 0) return null
  return (
    <div className="mt-4 flex gap-5">
      {buttons.map(({ name, href, mark }) => (
        <a
          key={name}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open in ${name}`}
          className="flex w-16 flex-col items-center gap-1 text-ink no-underline active:opacity-70"
        >
          <span className="flex size-14 items-center justify-center rounded-[16px] bg-surface shadow-sm">{mark}</span>
          <span aria-hidden="true" className="text-[12px] text-sub">
            {name}
          </span>
        </a>
      ))}
    </div>
  )
}

// Simple marks in the lucide style, not the brands' own logos: a circle with three sound arcs.
function SpotifyMark() {
  return (
    <Icon className="size-7 text-[#1db954]">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M7 9.6c3.4-1 7.1-.7 10 .9M7.7 12.7c2.7-.8 5.6-.5 7.9.8M8.4 15.6c2.1-.5 4.1-.3 5.8.6" />
    </Icon>
  )
}

// A rounded screen with a play triangle.
function YouTubeMark() {
  return (
    <Icon className="size-7 text-[#ff0033]">
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
      <path d="M10 9.3v5.4l4.6-2.7Z" fill="currentColor" />
    </Icon>
  )
}

// A sheet of lines, for the annotated lyrics Genius has.
function GeniusMark() {
  return (
    <Icon className="size-7 text-ink">
      <rect x="4" y="3.5" width="16" height="17" rx="3" />
      <path d="M8 8.5h8M8 12h8M8 15.5h5" />
    </Icon>
  )
}
