import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { Link } from 'react-router'
import { useApi } from '../../core/services'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { Button } from '../../core/ui/Button'
import { useBackLink } from '../../core/ui/cameFrom'
import { GroupedList } from '../../core/ui/List'
import { EmptyNote, Notice } from '../../core/ui/Notice'
import { ScreenHeader } from '../../core/ui/ScreenHeader'
import { SongBadges } from './badges'
import { learningKey, type SongSummary } from './music'
import { useLearnChorus } from './songs'

// Learning, at /music/learning: the Songs the Owner kept and is learning, the longest at Learning
// first, each opening its page, with one tap to move it up to Chorus.
export function LearningScreen() {
  const api = useApi()
  const back = useBackLink({ to: '/music', label: 'Music' })
  const learning = useQuery({ queryKey: learningKey, queryFn: () => api.get<SongSummary[]>('/api/music/learning') })
  const { learnChorus, problem } = useLearnChorus()
  const id = useId()

  return (
    <>
      <ScreenHeader back={back} title={<span id={id}>Learning</span>} />
      {problem && <Notice role="alert">{problem}</Notice>}
      {learning.isError && !learning.data && <LoadProblem message="Couldn't load Learning." retry={() => learning.refetch()} />}
      {learning.data && learning.data.length === 0 && (
        <EmptyNote>Nothing to learn yet. Keep Songs from the Inbox, and they wait here until you can sing the chorus.</EmptyNote>
      )}
      {learning.data && learning.data.length > 0 && (
        <GroupedList as="ul" labelledBy={id}>
          {learning.data.map((song) => (
            <LearningRow key={song.id} song={song} onChorus={() => learnChorus(song)} />
          ))}
        </GroupedList>
      )}
    </>
  )
}

// One Song at Learning: its title (and reading), artist and badges opening its page, and Chorus ✅.
function LearningRow({ song, onChorus }: { song: SongSummary; onChorus: () => void }) {
  return (
    <li className="my-0 flex items-center gap-3 pr-4">
      <Link
        to={`/music/songs/${encodeURIComponent(song.id)}`}
        viewTransition
        className="block min-w-0 flex-1 py-3 pl-4 text-ink no-underline active:opacity-70"
      >
        <span lang={song.language} className="block text-[17px] leading-snug font-semibold">
          {song.title}
        </span>
        {song.titleReading && (
          <span lang={song.language} className="block text-[13px] text-sub">
            {song.titleReading}
          </span>
        )}
        <span lang={song.language} className="mb-1.5 block text-[15px] text-sub">
          {song.artist}
        </span>
        <SongBadges song={song} />
      </Link>
      <Button aria-label={`Move ${song.title} to Chorus`} className="shrink-0" onPress={onChorus}>
        Chorus ✅
      </Button>
    </li>
  )
}
