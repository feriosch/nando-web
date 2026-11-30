import { useQuery } from '@tanstack/react-query'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { addDays, formatDayAs, formatLongDay, isDay } from '../../core/days'
import { useApi } from '../../core/services'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { useToday } from '../../core/today'
import { GroupedList, SectionHeader } from '../../core/ui/List'
import { EmptyNote } from '../../core/ui/Notice'
import { HeaderLink, ScreenHeader } from '../../core/ui/ScreenHeader'
import { SnapStrip } from '../../core/ui/SnapStrip'
import { Activity } from './Activity'
import { Board } from './Board'
import { formatDay, kcal, type DayView, type Entry, type Meal } from './calories'
import { rowClasses, Tile } from './rows'

// The Day view: a Day's Entries and how it stands against its Daily Limit, and its Steps and Burned
// Calories with what they come from. Its title and Day picker stay at the top; below them, the Days of
// the Editable Window sit side by side in a strip the Owner swipes across, oldest on the left, each
// scrolling on its own and keeping its place, for going back to the Day view (ADR 0020). A Day older
// than that, opened from History, shows on its own.
export function Day() {
  const { today, settings } = useToday()
  // Today unless the address names another Day, as the Day picker (or the history) does.
  const [searchParams, setSearchParams] = useSearchParams()
  const asked = searchParams.get('day')
  const day = asked && isDay(asked) ? asked : today
  const heading = day ? titleOf(day, today) : { title: 'Calories' }
  // Moving between Days is like switching tabs: it replaces the address rather than adding to it.
  const go = (picked: string) => setSearchParams(picked === today ? {} : { day: picked }, { replace: true })

  const days = today ? editableWindow(today) : []
  const at = day ? days.indexOf(day) : -1
  // The Day the strip is nearest as it moves, which the Day picker highlights.
  const [nearest, setNearest] = useState<number | null>(null)
  const highlighted = at >= 0 && nearest !== null ? days[nearest] : day

  return (
    <div className="fixed inset-0 flex flex-col bg-bg px-4 pt-[env(safe-area-inset-top)]">
      <ScreenHeader
        title={heading.title}
        subtitle={heading.subtitle}
        leading={<HeaderLink to="history">History</HeaderLink>}
        actions={<HeaderLink to="meals">Meals</HeaderLink>}
      />
      {day && today && <DayPicker day={day} today={today} highlighted={highlighted} days={days} pick={go} />}
      {/* No Day yet without the settings, which say what today is: the Days say so once there is one. */}
      {!day && settings.isError && <LoadProblem message="Couldn't load the Day." retry={() => settings.refetch()} />}
      {day && (
        <SnapStrip
          // A new Editable Window at midnight: the strip starts afresh on it.
          key={at >= 0 ? days[0] : day}
          label="Days"
          screens={at >= 0 ? days.map((shown) => <DayContent key={shown} day={shown} today={today} settings={settings} />) : [<DayContent key={day} day={day} today={today} settings={settings} />]}
          at={Math.max(at, 0)}
          onSettle={(index) => go(days[index])}
          onNearest={at >= 0 ? setNearest : undefined}
          // Kept for these Days only: across midnight, the strip's places are a Day off.
          keepsPlaces={at >= 0 ? days[0] : day}
          className="-mx-4 mt-2 min-h-0 flex-1"
          paneClassName="px-4 pb-[calc(76px+env(safe-area-inset-bottom))]"
        />
      )}
    </div>
  )
}

// The Editable Window: today and the 7 Days before it, oldest first.
function editableWindow(today: string): string[] {
  return Array.from({ length: 8 }, (_, i) => addDays(today, i - 7))
}

// One Day in the strip: its board, Entries and Activity, loaded on their own. `today` and `settings`
// come from the Day view's own useToday, rather than a clock per Day.
function DayContent({ day, today, settings }: { day: string } & ReturnType<typeof useToday>) {
  const api = useApi()
  const view = useQuery({
    queryKey: ['calories', 'day', day],
    queryFn: () => api.get<DayView>(`/api/calories/days/${day}`),
  })
  return (
    <>
      {(settings.isError || view.isError) && (
        <LoadProblem
          message="Couldn't load the Day."
          retry={() => {
            if (settings.isError) settings.refetch()
            if (view.isError) view.refetch()
          }}
        />
      )}
      {/* Once the settings are in too: the Activity's times are in the Owner Time Zone. */}
      {view.data && settings.data && <ReadOnlyDay view={view.data} note={noteOn(view.data, today)} timeZone={settings.data.timeZone} />}
    </>
  )
}

// What a Day with no Entries says in their place. The web app only reads: the Calories Assistant logs,
// but only on today and the 7 Days before it, so an older Day says nothing more.
function noteOn(view: DayView, today: string | undefined): string | undefined {
  if (view.entries.length > 0 || !today) return undefined
  if (view.day > today) return 'This Day hasn’t started yet.'
  if (view.day < addDays(today, -7)) return undefined
  return 'Log what you eat with the Calories Assistant in Telegram.'
}

// Today is "Today" over its long date; yesterday its short date over "Yesterday"; any other Day its
// short date over its long date.
function titleOf(day: string, today: string | undefined): { title: string; subtitle?: string } {
  if (day === today) return { title: 'Today', subtitle: formatLongDay(day) }
  if (today && day === addDays(today, -1)) return { title: formatDay(day), subtitle: 'Yesterday' }
  return { title: formatDay(day), subtitle: formatLongDay(day) }
}

// A chip per Day of the Editable Window, oldest on the left. The chip `highlighted` is the Day the
// strip is nearest, mid-swipe too; once a Day is landed on, the row scrolls its chip to the middle.
// The row scrolls on its own: a swipe on it never changes the Day. Older Days are opened from History.
function DayPicker({
  day,
  today,
  highlighted,
  days,
  pick,
}: {
  day: string
  today: string
  highlighted?: string
  days: string[]
  pick: (day: string) => void
}) {
  const row = useRef<HTMLDivElement>(null)
  const placed = useRef(false)

  useLayoutEffect(() => {
    const container = row.current
    if (!container) return
    const chip = container.querySelector<HTMLElement>(`[data-day="${day}"]`)
    const left = chip ? chip.offsetLeft - (container.clientWidth - chip.offsetWidth) / 2 : container.scrollWidth
    // In place at once when the screen opens; smoothly after, unless motion is reduced.
    const smooth = placed.current && typeof container.scrollTo === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    placed.current = true
    if (smooth) container.scrollTo({ left, behavior: 'smooth' })
    else container.scrollLeft = left
    // `days` follows `today`: a new array each render, which mustn't re-centre the row.
  }, [day, today])

  return (
    <div
      ref={row}
      role="group"
      aria-label="Day"
      className="relative -mx-4 flex shrink-0 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {days.map((chip) => (
        <button
          key={chip}
          type="button"
          data-day={chip}
          aria-pressed={chip === highlighted}
          aria-label={formatLongDay(chip)}
          onClick={() => pick(chip)}
          className="group m-0 flex h-[62px] min-h-0 w-11 shrink-0 flex-col items-center justify-center gap-1 rounded-[14px] bg-surface p-0 text-ink shadow-[0_1px_2px_rgb(0_0_0/0.05)] aria-pressed:bg-accent aria-pressed:text-accent-ink"
        >
          <span className="text-[11px] font-medium text-sub group-aria-pressed:text-accent-ink/85">
            {formatDayAs(chip, { weekday: 'short' })}
          </span>
          <span className="font-display text-[20px] leading-none font-bold">{formatDayAs(chip, { day: 'numeric' })}</span>
        </button>
      ))}
    </div>
  )
}

function ReadOnlyDay({ view, note, timeZone }: { view: DayView; note?: string; timeZone: string }) {
  return (
    <>
      <Board view={view} />
      <Entries entries={view.entries} footer={note} />
      <Activity day={view.day} activity={view.activity} timeZone={timeZone} />
    </>
  )
}

// The Day's Entries. `footer` says something about them all, and shows on its own when there are none.
function Entries({ entries, footer }: { entries: Entry[]; footer?: ReactNode }) {
  const api = useApi()
  const meals = useQuery({ queryKey: ['calories', 'meals', 'in-use'], queryFn: () => api.get<Meal[]>('/api/calories/meals') })
  // An Entry logged from a Meal shows the Meal's emoji.
  const emojiOf = (entry: Entry) => meals.data?.find((meal) => meal.id === entry.mealId)?.emoji ?? undefined

  if (entries.length === 0) return footer ? <EmptyNote>{footer}</EmptyNote> : null
  return (
    <>
      <SectionHeader id="calories-entries">Entries</SectionHeader>
      <GroupedList as="ul" labelledBy="calories-entries" footer={footer}>
        {entries.map((entry) => (
          <li key={entry.id}>
            <div className={rowClasses}>
              <EntryLine entry={entry} emoji={emojiOf(entry)} />
            </div>
          </li>
        ))}
      </GroupedList>
    </>
  )
}

// Such as "Sushi × 12, 45 kcal each: 540 kcal", the separators for screen readers only.
function EntryLine({ entry, emoji }: { entry: Entry; emoji?: string }) {
  return (
    <>
      <Tile>{emoji}</Tile>
      <span className="min-w-0 flex-1">
        <span className="block leading-snug">
          <span lang="ja">{entry.name}</span>
          {entry.servings > 1 && <span className="text-sub"> × {entry.servings}</span>}
        </span>
        {entry.servings > 1 && (
          <span className="block text-[13px] text-sub">
            <span className="sr-only">, </span>
            {kcal(entry.kcalPerServing)} kcal each
          </span>
        )}
      </span>
      <span className="shrink-0 tabular-nums">
        <span className="sr-only">: </span>
        {kcal(entry.kcal)} kcal
      </span>
    </>
  )
}
