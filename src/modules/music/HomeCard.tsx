import { LoadProblem } from '../../core/shell/LoadProblem'
import { CardHeader, CardLink, cardClasses } from '../../core/ui/HomeCard'
import { MicIcon } from './icon'
import { ownerTime } from './music'
import { useHomeCard, useOwnerTimeZone } from './songs'

// The Music Home Card: how many Songs are Suggested (in the Inbox), at Learning and Karaoke-ready
// (Chorus or Full), and when the next Song Hunt comes. It opens the Inbox, or the Karaoke List when
// the Inbox is empty.
export function MusicHomeCard() {
  const card = useHomeCard()
  const timeZone = useOwnerTimeZone()

  if (!card.data) {
    return (
      <div className={`${cardClasses} bg-surface`}>
        <CardHeader icon={<MicIcon />}>Music</CardHeader>
        {card.isError && (
          <div className="relative z-10">
            <LoadProblem message="Couldn't load Music." retry={() => card.refetch()} />
          </div>
        )}
        <CardLink to="/music">
          <span className="sr-only">Music</span>
        </CardLink>
      </div>
    )
  }
  const { suggested, learning, karaoke, nextHunt } = card.data
  return (
    <div className={`${cardClasses} bg-surface`}>
      <CardHeader icon={<MicIcon />}>Music</CardHeader>
      <CardLink to={suggested > 0 ? '/music' : '/music/karaoke'} className="mt-2 block text-ink">
        <span className="grid grid-cols-3 gap-2">
          <Count n={suggested} label="Suggested" highlight={suggested > 0} />{' '}
          <Count n={learning} label="Learning" />{' '}
          <Count n={karaoke} label="Karaoke-ready" />
        </span>
        {nextHunt && timeZone && (
          <span className="mt-2 block text-[15px] text-sub tabular-nums">Next Song Hunt {ownerTime(nextHunt, timeZone)}</span>
        )}
      </CardLink>
    </div>
  )
}

// One count, its number large over its label: "4 Suggested" to a screen reader.
function Count({ n, label, highlight = false }: { n: number; label: string; highlight?: boolean }) {
  return (
    <span className="flex flex-col">
      <span className={`text-[28px] leading-tight font-semibold tabular-nums ${highlight ? 'text-accent' : ''}`}>{n}</span>
      {/* A space between them, which the flex layout doesn't draw, so it reads "4 Suggested". */}{' '}
      <span className="text-[13px] text-sub">{label}</span>
    </span>
  )
}
