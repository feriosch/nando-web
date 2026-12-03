import { Button } from '../../core/ui/Button'
import { Sheet } from '../../core/ui/Sheet'
import { useLastShown } from '../../core/ui/useLastShown'
import { skipReasonName, skipReasonOrder, type Decision, type SkipReason, type SongSummary } from './music'

// The three decisions on a Suggested Song: Keep, Already know it, and Skip, which asks why first.
export function DecisionButtons({
  title,
  isDisabled = false,
  onDecide,
  onSkip,
}: {
  title: string
  isDisabled?: boolean
  onDecide: (decision: Decision) => void
  onSkip: () => void
}) {
  return (
    <div role="group" aria-label={`Decide ${title}`} className="flex flex-wrap gap-2">
      <Button variant="accent" isDisabled={isDisabled} onPress={() => onDecide({ decision: 'keep' })}>
        Keep
      </Button>
      <Button isDisabled={isDisabled} onPress={() => onDecide({ decision: 'known' })}>
        Already know it
      </Button>
      <Button isDisabled={isDisabled} onPress={onSkip}>
        Skip
      </Button>
    </div>
  )
}

// Why the Owner skips `song`: four Skip Reasons, one tap each. Dismissing it skips nothing.
export function SkipSheet({
  song,
  onClose,
  onPick,
}: {
  song: SongSummary | null
  onClose: () => void
  onPick: (song: SongSummary, reason: SkipReason) => void
}) {
  const shown = useLastShown(song)
  return (
    <Sheet isOpen={song !== null} onOpenChange={(open) => !open && onClose()} title="Why skip it?">
      {shown && (
        <>
          <p lang={shown.language} className="mt-0 mb-4 text-[15px] text-sub">
            {shown.title} · {shown.artist}
          </p>
          <div className="flex flex-wrap gap-2 pb-2">
            {skipReasonOrder.map((reason) => (
              <Button
                key={reason}
                onPress={() => {
                  onClose()
                  onPick(shown, reason)
                }}
              >
                {skipReasonName(reason)}
              </Button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}
