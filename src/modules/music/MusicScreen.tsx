import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { useApi } from '../../core/services'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { GroupedList, RowLink, SectionHeader } from '../../core/ui/List'
import { EmptyNote, Notice } from '../../core/ui/Notice'
import { ScreenHeader } from '../../core/ui/ScreenHeader'
import { SongBadges } from './badges'
import { DecisionButtons, SkipSheet } from './Decide'
import { inboxKey, ownerTime, settingsKey, type Decision, type MusicSettings, type SongSummary } from './music'
import { useDecide, useHomeCard, useOwnerTimeZone } from './songs'

// The Music screen, at /music: the Inbox, where the Owner decides each Suggested Song with one tap,
// under links to Learning and the Karaoke List.
export function MusicScreen() {
  const api = useApi()
  const inbox = useQuery({ queryKey: inboxKey, queryFn: () => api.get<SongSummary[]>('/api/music/inbox') })
  const card = useHomeCard()
  const { decide, problem } = useDecide()
  const [skipping, setSkipping] = useState<SongSummary | null>(null)
  const id = useId()

  return (
    <>
      <ScreenHeader title="Music" />
      <GroupedList>
        <RowLink to="/music/learning">
          <span className="flex items-center justify-between gap-3">
            <span className="text-[17px]">Learning</span>
            {card.data && <span className="text-[17px] text-sub tabular-nums">{card.data.learning}</span>}
          </span>
        </RowLink>
        <RowLink to="/music/karaoke">
          <span className="flex items-center justify-between gap-3">
            <span className="text-[17px]">Karaoke List</span>
            {card.data && <span className="text-[17px] text-sub tabular-nums">{card.data.karaoke}</span>}
          </span>
        </RowLink>
      </GroupedList>
      <section aria-labelledby={id}>
        <SectionHeader id={id}>Inbox</SectionHeader>
        {problem && <Notice role="alert">{problem}</Notice>}
        {inbox.isError && !inbox.data && <LoadProblem message="Couldn't load the Inbox." retry={() => inbox.refetch()} />}
        {inbox.data && inbox.data.length === 0 && <EmptyInbox />}
        {inbox.data && inbox.data.length > 0 && (
          <ul aria-labelledby={id} className="my-2 flex list-none flex-col gap-3 p-0">
            {inbox.data.map((song) => (
              <SongCard key={song.id} song={song} onDecide={(decision) => decide(song, decision)} onSkip={() => setSkipping(song)} />
            ))}
          </ul>
        )}
      </section>
      <SkipSheet song={skipping} onClose={() => setSkipping(null)} onPick={(song, skipReason) => decide(song, { decision: 'skip', skipReason })} />
    </>
  )
}

// One Suggested Song: its title (and reading) opening its page, its artist and badges, and the three
// decisions.
function SongCard({ song, onDecide, onSkip }: { song: SongSummary; onDecide: (decision: Decision) => void; onSkip: () => void }) {
  return (
    <li className="my-0 rounded-[14px] bg-surface p-4">
      <Link to={`/music/songs/${encodeURIComponent(song.id)}`} viewTransition className="block text-ink no-underline active:opacity-70">
        <span lang={song.language} className="block text-[19px] leading-snug font-semibold">
          {song.title}
        </span>
        {song.titleReading && (
          <span lang={song.language} className="block text-[13px] text-sub">
            {song.titleReading}
          </span>
        )}
      </Link>
      <p lang={song.language} className="mt-1 mb-2 text-[15px] text-sub">
        {song.artist}
      </p>
      <SongBadges song={song} />
      <div className="mt-3">
        <DecisionButtons title={song.title} onDecide={onDecide} onSkip={onSkip} />
      </div>
    </li>
  )
}

// What an empty Inbox says: when the next Song Hunt comes, or why none is coming.
function EmptyInbox() {
  const api = useApi()
  const card = useHomeCard()
  const timeZone = useOwnerTimeZone()
  const nextHunt = card.data?.nextHunt
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: () => api.get<MusicSettings>('/api/music/settings'),
    enabled: card.data !== undefined && nextHunt === null,
  })
  let when = ''
  if (nextHunt && timeZone) when = ` The next Song Hunt is ${ownerTime(nextHunt, timeZone)}.`
  else if (settings.data && !settings.data.songHunt.enabled) when = ' Song Hunts are off: ask the Music Assistant to turn them on.'
  else if (settings.data) when = ' The next Song Hunt waits until you have learnt more of the Songs you kept.'
  return <EmptyNote>Nothing to decide.{when}</EmptyNote>
}
