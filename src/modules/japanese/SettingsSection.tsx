import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { ApiError } from '../../core/api/client'
import { useLoadedSinceOnView } from '../../core/api/loaded'
import { Locked } from '../../core/ui/Locked'
import { useApi } from '../../core/services'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { Button } from '../../core/ui/Button'
import { GroupedList, ListRow, SectionHeader } from '../../core/ui/List'
import { saveFooter } from '../../core/ui/saveFooter'
import { homeCardKey, reviewSettingsKey, type ReviewSettings } from './reviews'

// The Japanese Settings Section: the Review group, how the Owner reviews their Cards.
export function JapaneseSettingsSection() {
  return <ReviewSettingsGroup />
}

// The Review group: each Deck's new Cards a day and the desired retention, saved together
// (ADR 0018).
function ReviewSettingsGroup() {
  const api = useApi()
  const settings = useQuery({ queryKey: reviewSettingsKey, queryFn: () => api.get<ReviewSettings>('/api/japanese/settings') })
  // The form sends all of the settings back, so it starts from ones loaded since the section came on view.
  const { fresh, formKey } = useLoadedSinceOnView(settings)
  const headingId = useId()
  return (
    <>
      <SectionHeader as="h3" id={headingId}>
        Review
      </SectionHeader>
      {settings.isError && <LoadProblem message="Couldn't load the review settings." retry={() => void settings.refetch()} />}
      {/* The form is the group's one landmark, named by its heading. */}
      {settings.data && (
        <Locked locked={!fresh}>
          <ReviewSettingsForm key={formKey} saved={settings.data} labelledBy={headingId} />
        </Locked>
      )}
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
