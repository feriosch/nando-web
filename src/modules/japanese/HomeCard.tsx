import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { CardHeader, cardClasses } from '../../core/ui/HomeCard'
import { lucideProps } from '../../core/ui/icons'
import { BrushIcon } from './icon'
import { deckNames, deckTitles, useHomeCard, type DeckCount, type DeckName } from './reviews'

// The Japanese Home Card: each Deck, with what is due and new this Review Day and the Reviews done,
// or "Done"; a tap on a Deck opens its Review screen (ADR 0018).
export function JapaneseHomeCard() {
  const card = useHomeCard()
  return (
    <div className={`${cardClasses} bg-surface`}>
      <CardHeader icon={<BrushIcon />} chevron={false}>
        Japanese
      </CardHeader>
      {card.isError && !card.data && <LoadProblem message="Couldn't load your Decks." retry={() => void card.refetch()} />}
      {card.data && (
        <ul aria-label="Decks" className="mt-2 mb-0 list-none divide-y-[0.5px] divide-line p-0">
          {deckNames.map((deck) => (
            <li key={deck}>
              <DeckRow deck={deck} count={card.data.decks[deck]} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function DeckRow({ deck, count }: { deck: DeckName; count: DeckCount }) {
  const done = count.due === 0 && count.newLeft === 0
  return (
    <Link
      to={`/japanese/review/${deck}`}
      viewTransition
      className="-mx-2 flex min-h-[52px] items-center gap-3 rounded-[12px] px-2 py-2 text-ink no-underline active:bg-fill"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[17px]">{deckTitles[deck]}</span>
        {count.reviewed > 0 && <span className="block text-[13px] text-sub">{count.reviewed} reviewed</span>}
      </span>
      <span className={`text-[15px] tabular-nums ${done ? 'text-sub' : 'font-semibold text-accent'}`}>
        {done ? 'Done' : `${count.due} due · ${count.newLeft} new`}
      </span>
      <ChevronRight {...lucideProps} className="-mr-1 size-5 shrink-0 text-sub" />
    </Link>
  )
}
