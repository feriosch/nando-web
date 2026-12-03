import type { ReactNode } from 'react'
import { crowdBadge, kindName, languageFlag, languageName, type SongSummary } from './music'

const chipClasses = 'inline-flex min-h-6 items-center gap-1 rounded-full bg-fill px-2.5 text-[13px] font-medium text-ink'

// A Song's language as a flag, its Crowd as a badge and whether it is a Classic or Trending, each
// named for VoiceOver, then any other badges in `children`.
export function SongBadges({ song, children }: { song: Pick<SongSummary, 'language' | 'crowd' | 'kind'>; children?: ReactNode }) {
  const crowd = crowdBadge(song.crowd)
  return (
    <p className="my-0 flex flex-wrap items-center gap-1.5">
      <span role="img" aria-label={languageName(song.language)} className="text-[20px] leading-none">
        {languageFlag(song.language)}
      </span>
      <span role="img" aria-label={crowd.name} title={crowd.name} className={chipClasses}>
        {crowd.badge}
      </span>
      <span className={chipClasses}>{kindName(song.kind)}</span>
      {children}
    </p>
  )
}

// A small badge in the fill colour, such as "On DAM"; `dim` in the secondary colour, such as "Not on
// JOYSOUND".
export function Chip({ label, dim = false }: { label: string; dim?: boolean }) {
  return <span className={`${chipClasses} ${dim ? 'text-sub' : ''}`}>{label}</span>
}
