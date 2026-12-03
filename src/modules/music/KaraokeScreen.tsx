import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useApi } from '../../core/services'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { useBackLink } from '../../core/ui/cameFrom'
import { GroupedList, SectionHeader } from '../../core/ui/List'
import { EmptyNote } from '../../core/ui/Notice'
import { ScreenHeader } from '../../core/ui/ScreenHeader'
import { SegmentedControl } from '../../core/ui/SegmentedControl'
import { ChevronRight } from 'lucide-react'
import { lucideProps } from '../../core/ui/icons'
import {
  crowdBadge,
  karaokeKey,
  languageFlag,
  languageName,
  languageOrder,
  type CrowdFilter,
  type KaraokeList,
  type Language,
  type SongSummary,
} from './music'

// The Karaoke List, at /music/karaoke: every Song at Chorus or Full, by language, Full ⭐ first. Made
// for a quick look in a dark karaoke room: large rows, and nothing that changes a Song.
export function KaraokeScreen() {
  const api = useApi()
  const back = useBackLink({ to: '/music', label: 'Music' })
  const [crowd, setCrowd] = useState(keptCrowd)
  const list = useQuery({
    queryKey: karaokeKey(crowd),
    queryFn: () => api.get<KaraokeList>(crowd === 'all' ? '/api/music/karaoke' : `/api/music/karaoke?crowd=${crowd}`),
    // The last filter's Songs stay, dimmed, until this one's arrive.
    placeholderData: keepPreviousData,
  })
  const languages = list.data ? languageOrder.filter((language) => list.data[language].length > 0) : []

  return (
    <>
      <ScreenHeader back={back} title="Karaoke List" />
      <div className="mt-2 mb-1">
        <SegmentedControl
          label="Crowd"
          options={crowdOptions}
          value={crowd}
          onChange={(next) => {
            setCrowd(next)
            keepCrowd(next)
          }}
        />
      </div>
      {list.isError && !list.data && <LoadProblem message="Couldn't load the Karaoke List." retry={() => list.refetch()} />}
      {list.data && languages.length === 0 && (
        <EmptyNote>
          {crowd === 'all'
            ? 'No Songs to sing yet. Songs show here once you can sing their chorus.'
            : `No Songs to sing with ${crowd === 'japanese' ? 'a Japanese' : 'an International'} crowd yet.`}
        </EmptyNote>
      )}
      {list.data && (
        <div className={list.isPlaceholderData ? 'opacity-50' : undefined}>
          {languages.map((language) => (
            <LanguageGroup key={language} language={language} songs={list.data[language]} crowd={crowd} />
          ))}
        </div>
      )}
    </>
  )
}

// Each Crowd as its badge over one word, as "International crowd" doesn't fit a third of the
// iPhone's width; named in full for VoiceOver.
const crowdOptions: { value: CrowdFilter; label: ReactNode; name: string }[] = [
  { value: 'all', label: 'All', name: 'All' },
  { value: 'japanese', label: <CrowdLabel badge="🇯🇵" word="Japanese" />, name: '🇯🇵 Japanese crowd' },
  { value: 'international', label: <CrowdLabel badge="🌍" word="International" />, name: '🌍 International crowd' },
]

function CrowdLabel({ badge, word }: { badge: string; word: string }) {
  return (
    <span className="flex flex-col items-center py-1 leading-tight">
      <span aria-hidden="true" className="text-[20px]">
        {badge}
      </span>
      {word}
    </span>
  )
}

// The Crowd filter is kept on this device, for the next karaoke night. localStorage can throw
// (blocked storage, private browsing): then it is All.
const crowdKey = 'nando.music.karaokeCrowd'

function keptCrowd(): CrowdFilter {
  try {
    const stored = localStorage.getItem(crowdKey)
    if (crowdOptions.some((option) => option.value === stored)) return stored as CrowdFilter
  } catch {
    // Fall through to All.
  }
  return 'all'
}

function keepCrowd(crowd: CrowdFilter) {
  try {
    localStorage.setItem(crowdKey, crowd)
  } catch {
    // Not kept: the next visit starts from All.
  }
}

// One language's Songs under its heading.
function LanguageGroup({ language, songs, crowd }: { language: Language; songs: SongSummary[]; crowd: CrowdFilter }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <SectionHeader id={id}>
        <span aria-hidden="true" className="text-[17px] tracking-normal">
          {languageFlag(language)}
        </span>
        {languageName(language)}
      </SectionHeader>
      <GroupedList as="ul" labelledBy={id}>
        {songs.map((song) => (
          <li key={song.id} className="my-0">
            <KaraokeRow song={song} crowd={crowd} />
          </li>
        ))}
      </GroupedList>
    </section>
  )
}

// One Song, large enough to read at a glance: its title (and reading) and artist, Full ⭐ marked, and
// its Crowd's badge where the filter doesn't already say it. A tap opens its page.
function KaraokeRow({ song, crowd }: { song: SongSummary; crowd: CrowdFilter }) {
  const badge = crowdBadge(song.crowd)
  const showCrowd = crowd === 'all' || song.crowd === 'both'
  return (
    <Link
      to={`/music/songs/${encodeURIComponent(song.id)}`}
      viewTransition
      className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left text-ink no-underline active:bg-fill focus-visible:-outline-offset-2"
    >
      <span className="min-w-0 flex-1">
        <span lang={song.language} className="block text-[20px] leading-snug font-semibold">
          {song.title}
        </span>
        {song.titleReading && (
          <span lang={song.language} className="block text-[14px] text-sub">
            {song.titleReading}
          </span>
        )}
        <span lang={song.language} className="block text-[16px] text-sub">
          {song.artist}
        </span>
      </span>
      {song.progress === 'full' && (
        <span role="img" aria-label="Full" title="Full" className="shrink-0 text-[22px] leading-none">
          ⭐
        </span>
      )}
      {showCrowd && (
        <span role="img" aria-label={badge.name} title={badge.name} className="shrink-0 text-[22px] leading-none">
          {badge.badge}
        </span>
      )}
      <ChevronRight {...lucideProps} className="-mr-1.5 size-5 shrink-0 text-sub" />
    </Link>
  )
}
