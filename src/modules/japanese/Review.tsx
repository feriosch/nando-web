import { useQuery } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Button as AriaButton } from 'react-aria-components'
import { Link, Navigate, useParams } from 'react-router'
import { ApiError } from '../../core/api/client'
import { useApi } from '../../core/services'
import type { CoreSettings } from '../../core/settings/settings'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { useBackLink } from '../../core/ui/cameFrom'
import { Button } from '../../core/ui/Button'
import { EmptyNote } from '../../core/ui/Notice'
import { ScreenHeader } from '../../core/ui/ScreenHeader'
import { GroupedList, SectionHeader, rowLinkClasses } from '../../core/ui/List'
import { lucideProps } from '../../core/ui/icons'
import { ChevronRight } from 'lucide-react'
import { Chip, type ChipTone } from './chips'
import { RegisterScales } from './register'
import { words } from './japanese'
import { askProblem, useAskClaude } from './wordRequests'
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

// The Review screen, at /japanese/review/:deck: the Deck's next Card, its front first; a tap turns it
// over to its answer, and back again. On its answer the Owner grades it with one of four buttons,
// each saying when the Card would come back (ADR 0018). From the answer they can ask Claude to improve the Word for that
// direction. Undo takes back the last grade.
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
  // A new Card, or the same one back after a grade (Again) or an Undo, starts on its front; the
  // same Card loaded again, with nothing graded, stays as it is.
  const shown = `${card?.id}/${next.data?.reviewed}`
  const [shownFor, setShownFor] = useState(shown)
  if (shownFor !== shown) {
    setShownFor(shown)
    setFlipped(false)
  }
  useReloadAt(next.data?.nextAt ?? null, next.dataUpdatedAt, () => void next.refetch())
  const cardRef = useRef<HTMLDivElement>(null)
  const flip = useFlip(cardRef, shown, flipped, setFlipped)

  const busy = grade.isPending || undo.isPending
  const sendGrade = (g: Grade) => {
    if (!card || busy) return
    undo.reset()
    grade.mutate({ card, grade: g }, { onSuccess: () => setCanUndo(true) })
  }
  const sendUndo = () => {
    if (busy) return
    grade.reset()
    undo.mutate(undefined, {
      onSuccess: () => setCanUndo(false),
      // Kept to try again, unless the server says there is nothing to undo.
      onError: (error) => error instanceof ApiError && error.status === 409 && setCanUndo(false),
    })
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
        // The Card is read out on its own; a button over the whole of it turns it over, either way.
        <div
          ref={cardRef}
          className={`relative rounded-[22px] bg-surface px-5 pt-7 text-center ${flipped ? 'pb-7' : 'flex min-h-[45vh] flex-col justify-center pb-16'}`}
        >
          {card.leech && (
            <p className="mt-0 mb-3">
              <Chip tone="n1">Leech</Chip>
            </p>
          )}
          <section aria-label="Card">
            <Face card={card} flipped={flipped} />
          </section>
          {flipped && <AskToImprove key={card.id} card={card} asked={Boolean(card.wordRequest ?? card.leech?.wordRequest)} />}
          <AriaButton
            aria-label={flipped ? 'Show front' : 'Show answer'}
            onPress={flip}
            // Pressed, the front dims; the answer doesn't, as a finger landing to scroll it would.
            className={`absolute inset-0 flex w-full items-end justify-center rounded-[22px] border-0 bg-transparent pb-7 text-[13px] font-normal text-sub ${flipped ? '' : 'data-[pressed]:bg-ink/5'}`}
          >
            {!flipped && <span aria-hidden>Tap to show the answer</span>}
          </AriaButton>
        </div>
      )}
      {(grade.isError || undo.isError) && (
        <p role="alert" className="mx-4 mt-3 mb-0 text-center text-[15px] text-sub">
          {grade.isError ? "Couldn't save that grade. Grade it again." : "Couldn't undo. Try again."}
        </p>
      )}
      {card && flipped && <GradeButtons card={card} disabled={busy} onGrade={sendGrade} />}
    </>
  )
}

// On a Card's answer: a button asking Claude to improve its Word for this direction, or, once asked,
// that it was. Grading never waits for it.
function AskToImprove({ card, asked }: { card: Card; asked: boolean }) {
  const ask = useAskClaude()
  if (asked || ask.isSuccess) {
    return (
      <p role="status" className="relative z-10 mt-5 mb-0 text-[15px] text-sub">
        Asked Claude
      </p>
    )
  }
  return (
    // Over the button that turns the Card, so a tap here asks rather than turns.
    <div className="relative z-10 mt-5 flex flex-col items-center gap-2">
      <Button
        variant="quiet"
        isDisabled={ask.isPending}
        onPress={() => ask.mutate({ kind: 'improve', wordId: card.wordId, deck: card.deck })}
      >
        Ask Claude to improve
      </Button>
      {ask.isError && (
        <p role="alert" className="my-0 text-[13px] text-sub">
          {askProblem(ask.error)}
        </p>
      )}
    </div>
  )
}

// How long each half of turning a Card over takes: the side shown turning edge-on, then the other
// turning in from there, 280ms in all.
const turnOutMs = 130
const turnInMs = 150

// The turn's three positions: upright, and edge-on as it leaves and as the other side arrives.
const upright = 'perspective(1200px) rotateY(0deg)'
const edgeOn = 'perspective(1200px) rotateY(90deg)'
const arriving = 'perspective(1200px) rotateY(-90deg)'

// Turns the Card in `ref` over, either way: the side shown turns edge-on, then `setFlipped` shows the
// other, which turns in. Under Reduce Motion, or without Web Animations, the other side shows at
// once. Taps while it turns do nothing more, and a Card that changes meanwhile (`shown`) shows its
// front, upright.
function useFlip(ref: RefObject<HTMLElement | null>, shown: string, flipped: boolean, setFlipped: (flipped: boolean) => void) {
  const turn = useRef<{ shown: string; animation: Animation } | null>(null)
  const current = useRef(shown)
  useLayoutEffect(() => {
    current.current = shown
    if (turn.current && turn.current.shown !== shown) {
      turn.current.animation.cancel?.()
      turn.current = null
    }
  }, [shown])
  // The side turned edge-on stays so until the other is on screen, which then turns in from there;
  // taps while it does do nothing either.
  useLayoutEffect(() => {
    const turned = turn.current
    turn.current = null
    if (!turned || !ref.current) return
    turned.animation.cancel?.()
    const animation = ref.current.animate([{ transform: arriving }, { transform: upright }], {
      duration: turnInMs,
      easing: 'ease-out',
    })
    turn.current = { shown: turned.shown, animation }
    void animation.finished
      .catch(() => {})
      .then(() => {
        if (turn.current?.animation === animation) turn.current = null
      })
    // `ref` never changes; the side shown does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flipped])
  return () => {
    const element = ref.current
    if (turn.current?.shown === shown) return
    const to = !flipped
    if (!element || typeof element.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setFlipped(to)
      return
    }
    const animation = element.animate([{ transform: upright }, { transform: edgeOn }], {
      duration: turnOutMs,
      easing: 'ease-in',
      fill: 'forwards',
    })
    turn.current = { shown, animation }
    void animation.finished
      .catch(() => {})
      .then(() => {
        // Unless another Card came meanwhile, which the effect above set upright.
        if (current.current === shown) setFlipped(to)
      })
  }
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

// How early the server shows a learning Card when nothing else is left, as Anki learns ahead.
const learnAheadMs = 20 * 60 * 1000

// Calls `reload` once the learning Card due at `at` can be shown, 20 minutes before it is due, and
// again a minute after each answer that still has none (`loadedAt`), such as when this phone's
// clock runs ahead of the server's.
function useReloadAt(at: string | null, loadedAt: number, reload: () => void) {
  useEffect(() => {
    if (!at) return
    const wait = Math.max(new Date(at).getTime() - learnAheadMs - Date.now(), 60 * 1000)
    const timer = setTimeout(reload, wait)
    return () => clearTimeout(timer)
    // `reload` is a fresh function each render; the time and the last answer decide the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, loadedAt])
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
      // On the screen's own background, so the Card's text never shows through as it scrolls under;
      // its background also fills the space down to the tab bar. Above everything on the Card, which
      // lifts Ask Claude to improve over the button that turns it.
      className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 -mx-4 mt-2 grid grid-cols-4 gap-2 bg-bg px-4 py-2 before:absolute before:inset-x-0 before:top-full before:h-[76px] before:bg-bg"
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
    register: front.register ? null : back.register,
  }
  return (
    <>
      <Side side={{ ...front, related: [] }} />
      <hr className="my-6 border-0 border-t-[0.5px] border-line" />
      <Side side={answer} />
    </>
  )
}

// One side's fields, centred and large, as the Benkyo cards laid them out, with the Word's JLPT
// level on the back.
function Side({ side }: { side: CardSide }) {
  // The level chip says what the jlpt_n1 Word Tag would.
  const tags = [...side.flags, ...side.usage].filter((tag) => !(side.level === 'N1' && tag === 'jlpt_n1'))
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
      {(side.level || tags.length > 0) && (
        // The Word's JLPT level, as Search names its Group, then its Word Tags.
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {side.level && (
            // In a line of its own, as each Word Tag is in its <li>, so they line up.
            <p className="m-0">
              <Chip tone={levelTones[side.level] ?? 'accent'}>JLPT {side.level}</Chip>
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
        </div>
      )}
      <RegisterScales register={side.register} className="mt-1" />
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
