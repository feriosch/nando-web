import { useQuery } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Button as AriaButton } from 'react-aria-components'
import { Link, Navigate, useParams } from 'react-router'
import { useApi } from '../../core/services'
import type { CoreSettings } from '../../core/settings/settings'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { useBackLink } from '../../core/ui/cameFrom'
import { EmptyNote } from '../../core/ui/Notice'
import { ScreenHeader } from '../../core/ui/ScreenHeader'
import { GroupedList, SectionHeader, rowLinkClasses } from '../../core/ui/List'
import { lucideProps } from '../../core/ui/icons'
import { ChevronRight } from 'lucide-react'
import { Chip, type ChipTone } from './chips'
import { words } from './japanese'
import {
  deckNames,
  deckTitles,
  grades,
  isDeckName,
  useDeck,
  useGrade,
  useUndo,
  type Card,
  type CardSide,
  type Deck,
  type DeckName,
  type Grade,
  type Related,
} from './reviews'

// The Review screen, at /japanese/review/:deck: the Deck's next Card, its front first; a tap flips it
// to its answer, and the Owner grades it with one of four buttons, each saying when the Card would
// come back (ADR 0018). Undo takes back the last grade.
export function Review() {
  const { deck } = useParams()
  if (!isDeckName(deck)) return <Navigate to="/japanese" replace />
  return <DeckReview key={deck} deck={deck} />
}

function DeckReview({ deck }: { deck: DeckName }) {
  const next = useDeck(deck)
  const grade = useGrade(deck)
  const undo = useUndo(deck)
  const back = useBackLink({ to: '/japanese', label: 'Search' })
  // Whether the Card on screen shows its answer.
  const [flipped, setFlipped] = useState(false)
  // Whether there is a grade to take back: one given on this screen since the last Undo.
  const [canUndo, setCanUndo] = useState(false)
  const card = next.data?.card ?? null
  // A new Card, or the same one back (after Again, or Undo), starts on its front.
  const [shownFor, setShownFor] = useState(next.data)
  if (shownFor !== next.data) {
    setShownFor(next.data)
    setFlipped(false)
  }
  useReloadAt(next.data?.nextAt ?? null, () => void next.refetch())

  const busy = grade.isPending || undo.isPending
  const sendGrade = (g: Grade) => {
    if (!card || busy) return
    grade.mutate({ card, grade: g }, { onSuccess: () => setCanUndo(true) })
  }
  const sendUndo = () => {
    if (busy) return
    undo.mutate(undefined, { onSettled: () => setCanUndo(false) })
  }

  return (
    <>
      <ScreenHeader
        back={back}
        title={deckTitles[deck]}
        subtitle={next.data && counts(next.data)}
        actions={
          canUndo && (
            <AriaButton
              onPress={sendUndo}
              isDisabled={busy}
              className="-mx-2 flex min-h-11 items-center px-2 text-[17px] text-accent data-[disabled]:opacity-50"
            >
              Undo
            </AriaButton>
          )
        }
      />
      {next.isError && !next.data && <LoadProblem message="Couldn't load this Deck." retry={() => void next.refetch()} />}
      {next.data && !card && <Done deck={next.data} />}
      {card && (
        <>
          {flipped ? (
            <section aria-label="Card" className="rounded-[22px] bg-surface px-5 py-7 text-center">
              <Face card={card} flipped />
            </section>
          ) : (
            <AriaButton
              aria-label="Show answer"
              onPress={() => setFlipped(true)}
              className="block min-h-[45vh] w-full rounded-[22px] bg-surface px-5 py-7 text-center font-normal text-ink data-[pressed]:opacity-80"
            >
              <section aria-label="Card">
                <Face card={card} flipped={false} />
              </section>
              <p aria-hidden className="mt-8 mb-0 text-[13px] text-sub">
                Tap to show the answer
              </p>
            </AriaButton>
          )}
          {(grade.isError || undo.isError) && (
            <p role="alert" className="mx-4 mt-3 mb-0 text-center text-[15px] text-sub">
              {grade.isError ? "Couldn't save that grade. Grade it again." : "Couldn't undo. Try again."}
            </p>
          )}
          {flipped && <GradeButtons card={card} disabled={busy} onGrade={sendGrade} />}
        </>
      )}
    </>
  )
}

// How the Review Day stands, such as "12 due · 7 new · 30 reviewed".
function counts(deck: Deck): string {
  return `${deck.due} due · ${deck.newLeft} new · ${deck.reviewed} reviewed`
}

// What the screen says with no Card for now.
function Done({ deck }: { deck: Deck }) {
  const time = useOwnerTime(deck.nextAt)
  if (deck.nextAt) return <EmptyNote>{time ? `Next Card at ${time}.` : 'More Cards later today.'}</EmptyNote>
  return <EmptyNote>All done for this Review Day.</EmptyNote>
}

// `at` as a clock time in the Owner Time Zone, such as "21:45", once the settings have loaded.
function useOwnerTime(at: string | null): string | undefined {
  const api = useApi()
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<CoreSettings>('/api/settings'), enabled: at !== null })
  if (!at || !settings.data) return undefined
  return new Intl.DateTimeFormat('en-GB', { timeZone: settings.data.timeZone, hour: '2-digit', minute: '2-digit' }).format(new Date(at))
}

// Calls `reload` at `at`, when the next learning Card is due.
function useReloadAt(at: string | null, reload: () => void) {
  useEffect(() => {
    if (!at) return
    const timer = setTimeout(reload, Math.max(0, new Date(at).getTime() - Date.now()))
    return () => clearTimeout(timer)
    // `reload` is a fresh function each render; the time alone decides the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at])
}

const gradeNames: Record<Grade, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' }

// Whole class names, so Tailwind finds them: Again in the red of N1, Good in the accent, Easy in the
// green of Basic.
const gradeClasses: Record<Grade, string> = {
  again: 'bg-level-n1/12 text-level-n1',
  hard: 'bg-fill text-ink',
  good: 'bg-accent text-accent-ink',
  easy: 'bg-level-basic/12 text-level-basic',
}

// The four grades, pinned above the tab bar, each with when it would bring the Card back.
function GradeButtons({ card, disabled, onGrade }: { card: Card; disabled: boolean; onGrade: (grade: Grade) => void }) {
  return (
    <div
      role="group"
      aria-label="Grade"
      // On the screen's own background, so the Card's text never shows through as it scrolls under.
      className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] -mx-4 mt-2 grid grid-cols-4 gap-2 bg-bg px-4 py-2"
    >
      {grades.map((g) => (
        <AriaButton
          key={g}
          aria-label={`${gradeNames[g]}, ${card.grades[g].label}`}
          onPress={() => onGrade(g)}
          isDisabled={disabled}
          className={`flex min-h-[56px] flex-col items-center justify-center rounded-[14px] text-[16px] font-semibold data-[disabled]:opacity-60 data-[pressed]:opacity-70 ${gradeClasses[g]}`}
        >
          {gradeNames[g]}
          <span className="text-[12px] font-normal opacity-80">{card.grades[g].label}</span>
        </AriaButton>
      ))}
    </div>
  )
}

// A Card as it shows now: its front, and once flipped, its answer under a rule. Flipped, the
// Related entries are the back's, whole, instead of the front's masked ones.
function Face({ card, flipped }: { card: Card; flipped: boolean }) {
  const { front, back } = card
  if (!flipped) return <Side side={front} />
  // What the back adds to the front.
  const answer: CardSide = {
    ...back,
    word: front.word ? null : back.word,
    definition: front.definition ? null : back.definition,
    type: front.type ? null : back.type,
    flags: front.flags.length > 0 ? [] : back.flags,
    usage: front.usage.length > 0 ? [] : back.usage,
    notes: front.notes ? null : back.notes,
  }
  return (
    <>
      <Side side={{ ...front, related: [] }} />
      <hr className="my-6 border-0 border-t-[0.5px] border-line" />
      <Side side={answer} />
    </>
  )
}

// One side's fields, centred and large, as the Benkyo cards laid them out.
function Side({ side }: { side: CardSide }) {
  const tags = [...side.flags, ...side.usage]
  return (
    <div className="flex flex-col items-center gap-2">
      {side.word && (
        <p lang="ja" className="my-0 font-display text-[52px] leading-tight font-bold">
          {side.word}
        </p>
      )}
      {side.reading && (
        <p lang="ja" className="my-0 text-[22px] text-sub">
          {side.reading}
        </p>
      )}
      {side.definition && (
        <p lang="es" className="my-0 text-[26px] leading-snug font-semibold text-balance">
          {side.definition}
        </p>
      )}
      {side.type && (
        <p lang="ja" className="my-0 text-[20px]">
          {side.type}
        </p>
      )}
      {tags.length > 0 && (
        <ul aria-label="Word Tags" className="m-0 flex list-none flex-wrap justify-center gap-1.5 p-0">
          {tags.map((tag) => (
            <li key={tag}>
              <Chip>{words(tag)}</Chip>
            </li>
          ))}
        </ul>
      )}
      {side.sentence && (
        <div className="mt-3 w-full rounded-[14px] bg-fill px-4 py-3 text-left">
          <p lang="ja" className="my-0 text-[18px]">
            {side.sentence}
          </p>
          {side.translation && (
            <p lang="es" className="mt-1 mb-0 text-[15px] text-sub">
              {side.translation}
            </p>
          )}
        </div>
      )}
      {side.notes && (
        <p lang="es" className="mt-2 mb-0 w-full text-left text-[15px] text-sub">
          {side.notes}
        </p>
      )}
      {side.related.length > 0 && (
        <ul aria-label="Related" className="mt-2 mb-0 w-full list-none divide-y-[0.5px] divide-line p-0 text-left">
          {side.related.map((related, i) => (
            <RelatedRow key={i} related={related} />
          ))}
        </ul>
      )}
    </div>
  )
}

// Each kind of Word Link's mark, as the Benkyo cards wrote them: = synonym, ✕ antonym, ~ related.
const kindMarks: Record<string, string> = { synonym: '=', antonym: '✕', related: '~' }

const levelTones: Record<string, ChipTone> = { N3: 'n3', N2: 'n2', N1: 'n1' }

function RelatedRow({ related }: { related: Related }): ReactNode {
  return (
    <li className="py-2">
      <span className="flex flex-wrap items-center gap-1.5">
        <span aria-hidden className="w-4 text-center text-sub">
          {kindMarks[related.kind] ?? '~'}
        </span>
        <span lang="ja" className="text-[17px]">
          {related.word}
        </span>
        {related.level && <Chip tone={levelTones[related.level] ?? 'accent'}>{related.level}</Chip>}
        {related.nuanceTags.map((tag) => (
          <Chip key={tag}>{words(tag)}</Chip>
        ))}
      </span>
      {related.note && (
        <span lang="es" className="mt-0.5 block pl-5.5 text-[14px] text-sub">
          {related.note}
        </span>
      )}
    </li>
  )
}

// The Decks, each a row opening its Review screen with what is left of the Review Day, such as
// "12 due · 7 new", or "Done".
export function DeckLinks() {
  return (
    <>
      <SectionHeader id="japanese-review">Review</SectionHeader>
      <GroupedList as="ul" labelledBy="japanese-review">
        {deckNames.map((deck) => (
          <li key={deck}>
            <DeckLink deck={deck} />
          </li>
        ))}
      </GroupedList>
    </>
  )
}

function DeckLink({ deck }: { deck: DeckName }) {
  const next = useDeck(deck)
  const data = next.data
  const left = data && (data.due > 0 || data.card !== null ? `${data.due} due · ${data.newLeft} new` : 'Done')
  return (
    <Link to={`/japanese/review/${deck}`} viewTransition className={rowLinkClasses}>
      <span className="min-w-0 flex-1">{deckTitles[deck]}</span>
      {left && <span className="text-[15px] text-sub">{left}</span>}
      <ChevronRight {...lucideProps} className="-mr-1.5 size-5 shrink-0 text-sub" />
    </Link>
  )
}
