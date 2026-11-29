import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Share as ShareIcon } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../../core/api/client'
import { useLoadedSinceMount } from '../../core/api/loaded'
import { useApi, useShare } from '../../core/services'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { Button } from '../../core/ui/Button'
import { lucideProps } from '../../core/ui/icons'
import { GroupedList, ListRow, SectionHeader } from '../../core/ui/List'
import { pillClasses } from '../../core/ui/pill'
import { saveFooter } from '../../core/ui/saveFooter'
import { rowLinkClasses } from '../../core/ui/List'
import { homeCardKey, reviewSettingsKey, type ReviewSettings } from './reviews'

// Where the JLPT deck comes from: every Word studied for the JLPT, for AnkiMobile's import.
const deckPath = '/api/japanese/anki/jlpt.csv'

// The Japanese Settings Section: the Review group, how the Owner reviews their Cards, and the Anki
// group, with the JLPT deck's export.
export function JapaneseSettingsSection() {
  return (
    <>
      <ReviewSettingsGroup />
      <AnkiExport />
    </>
  )
}

// The Review group: each Deck's new Cards a day and the desired retention, saved together
// (ADR 0018).
function ReviewSettingsGroup() {
  const api = useApi()
  const settings = useQuery({ queryKey: reviewSettingsKey, queryFn: () => api.get<ReviewSettings>('/api/japanese/settings') })
  // The form sends all of the settings back, so it starts from ones loaded since the section opened.
  const loaded = useLoadedSinceMount(settings)
  const headingId = useId()
  return (
    <>
      <SectionHeader as="h3" id={headingId}>
        Review
      </SectionHeader>
      {settings.isError && <LoadProblem message="Couldn't load the review settings." retry={() => void settings.refetch()} />}
      {/* The form is the group's one landmark, named by its heading. */}
      {loaded && settings.data && <ReviewSettingsForm saved={settings.data} labelledBy={headingId} />}
    </>
  )
}

function ReviewSettingsForm({ saved, labelledBy }: { saved: ReviewSettings; labelledBy: string }) {
  const api = useApi()
  const queryClient = useQueryClient()
  const [recognition, setRecognition] = useState(String(saved.newCards.recognition))
  const [production, setProduction] = useState(String(saved.newCards.production))
  const [retention, setRetention] = useState(String(Math.round(saved.desiredRetention * 100)))
  const [problem, setProblem] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: (settings: ReviewSettings) => api.put('/api/japanese/settings', settings),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reviewSettingsKey })
      // What the Decks show today follows the new limits.
      void queryClient.invalidateQueries({ queryKey: homeCardKey })
      void queryClient.invalidateQueries({ queryKey: ['japanese', 'decks'] })
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const newCards = { recognition: wholeIn(recognition, 0, 50), production: wholeIn(production, 0, 50) }
    const percent = wholeIn(retention, 70, 97)
    let invalid: string | null = null
    if (newCards.recognition === undefined || newCards.production === undefined) {
      invalid = 'Enter the new Cards a day as a whole number from 0 to 50.'
    } else if (percent === undefined) {
      invalid = 'Enter the desired retention as a whole percentage from 70 to 97.'
    }
    if (invalid || newCards.recognition === undefined || newCards.production === undefined || percent === undefined) {
      setProblem(invalid)
      save.reset()
      return
    }
    setProblem(null)
    save.mutate({ newCards: { recognition: newCards.recognition, production: newCards.production }, desiredRetention: percent / 100 })
  }

  const footer = (
    <>
      <p className="my-0">Higher retention brings Cards back sooner: more Reviews a day.</p>
      {saveFooter(save.isSuccess && 'Saved.', problem ?? (save.isError ? describeSave(save.error) : null))}
    </>
  )
  return (
    <form onSubmit={submit} aria-labelledby={labelledBy} className="my-0">
      <GroupedList footer={footer}>
        <NumberRow label="New Recognition Cards a day" value={recognition} onChange={setRecognition} />
        <NumberRow label="New Production Cards a day" value={production} onChange={setProduction} />
        <NumberRow label="Desired retention" unit="%" value={retention} onChange={setRetention} />
      </GroupedList>
      <div className="mt-3 flex justify-end">
        <Button type="submit" variant="accent">
          Save
        </Button>
      </div>
    </form>
  )
}

// A row with a whole number typed on the right, after its label; `unit` follows the field and
// names it for a screen reader, as "Desired retention (%)".
function NumberRow({ label, unit, value, onChange }: { label: string; unit?: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <ListRow className="text-[17px]">
      <label htmlFor={id} className="my-0 flex min-h-11 flex-1 items-center">
        {label}
        {unit && <span className="sr-only"> ({unit})</span>}
      </label>
      <span className="flex items-center gap-1 text-sub">
        <input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          inputMode="numeric"
          className="m-0 w-14 border-0 bg-transparent p-0 text-right text-[17px] text-sub tabular-nums outline-none"
        />
        {unit && <span aria-hidden="true">{unit}</span>}
      </span>
    </ListRow>
  )
}

// `typed` as a whole number from `min` to `max`, or undefined.
function wholeIn(typed: string, min: number, max: number): number | undefined {
  const trimmed = typed.trim()
  if (!/^\d+$/.test(trimmed)) return undefined
  const n = Number(trimmed)
  return n >= min && n <= max ? n : undefined
}

// Why the settings weren't saved: the server's own message for a value it refused.
function describeSave(error: unknown): string {
  if (error instanceof ApiError && error.status === 400 && error.detail) return `Couldn't save the review settings: ${error.detail}`
  return "Couldn't save the review settings."
}

// "Export JLPT deck": fetches the deck and hands it to the share sheet, for AnkiMobile, or to the
// downloads on a desktop. Safari opens the share sheet only within a tap; if fetching took too long
// for that, the row offers the fetched deck to share with another tap.
function AnkiExport() {
  const api = useApi()
  const share = useShare()
  // The deck, fetched but refused by Safari, waiting for a tap to share it.
  const [ready, setReady] = useState<File | null>(null)
  // Set straight from the tap, so a quick second tap can't start again before `isPending` reaches
  // the row.
  const working = useRef(false)
  const exportDeck = useMutation({
    mutationFn: (job: () => Promise<void>) => job(),
    onSettled: () => {
      working.current = false
    },
  })

  // Both taps are native buttons' onClick, so the share sheet opens within the tap.
  function start(job: () => Promise<void>) {
    if (working.current) return
    working.current = true
    exportDeck.mutate(job)
  }

  function tapExport() {
    start(async () => {
      const file = await api.file(deckPath)
      // A desktop has no share sheet for files: the deck goes to its downloads.
      if (!share.canShareFiles([file])) {
        share.download(file)
        return
      }
      await settle(share.shareFiles([file]), file)
    })
  }

  function tapShare(file: File) {
    // A second tap while the sheet is opening asks for nothing.
    if (working.current) return
    // Asked for before anything is awaited, while the tap still counts.
    const sharing = share.shareFiles([file])
    start(() => settle(sharing, file))
  }

  // How a share sheet ended: shared, or closed by the Owner, which is not a problem either way; or
  // refused by Safari, keeping `file` ready for another tap.
  async function settle(sharing: Promise<void>, file: File) {
    try {
      await sharing
      setReady(null)
    } catch (error) {
      if (isNamed(error, 'AbortError')) return setReady(null)
      if (isNamed(error, 'NotAllowedError')) return setReady(file)
      throw new ShareFailed(error)
    }
  }

  const rowClasses = `${rowLinkClasses} m-0 rounded-none bg-transparent text-[17px] font-normal`
  return (
    <>
      <SectionHeader as="h3">Anki</SectionHeader>
      <GroupedList
        footer={
          <>
            <p className="my-0">In AnkiMobile, set Existing notes to Update.</p>
            {saveFooter(false, exportDeck.isError ? describe(exportDeck.error) : null)}
          </>
        }
      >
        {ready ? (
          <button type="button" onClick={() => tapShare(ready)} disabled={exportDeck.isPending} className={rowClasses}>
            <span className="min-w-0 flex-1 truncate text-accent">Share {ready.name}</span>
            <ShareIcon {...lucideProps} className="size-5 shrink-0 text-accent" />
          </button>
        ) : (
          <button type="button" onClick={tapExport} disabled={exportDeck.isPending} className={rowClasses}>
            <span className="flex-1">Export JLPT deck</span>
            {exportDeck.isPending ? (
              <span className="text-[15px] text-sub">Preparing…</span>
            ) : (
              <ShareIcon {...lucideProps} className="size-5 shrink-0 text-accent" />
            )}
          </button>
        )}
      </GroupedList>
      {exportDeck.isError && (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={tapExport} className={pillClasses('quiet')}>
            Try again
          </button>
        </div>
      )}
    </>
  )
}

// The deck was fetched, but the share sheet failed with `cause`.
class ShareFailed extends Error {
  constructor(cause: unknown) {
    super("Couldn't share the JLPT deck.", { cause })
  }
}

// Why the deck couldn't be exported: the share sheet failed, or the deck couldn't be fetched, with
// the server's own message if it gave one.
function describe(error: unknown): string {
  if (error instanceof ShareFailed) return error.message
  if (error instanceof ApiError && error.detail) return `Couldn't get the JLPT deck: ${error.detail}`
  if (error instanceof ApiError) return "Couldn't get the JLPT deck."
  return "Couldn't get the JLPT deck. Check the connection."
}

function isNamed(error: unknown, name: string): boolean {
  return error instanceof DOMException && error.name === name
}
