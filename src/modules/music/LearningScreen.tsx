import { useBackLink } from '../../core/ui/cameFrom'
import { EmptyNote } from '../../core/ui/Notice'
import { ScreenHeader } from '../../core/ui/ScreenHeader'

// Learning, at /music/learning: the Songs the Owner kept and is learning. A stub until
// feriosch/nando-server#317 lists them, each with its Progress control.
export function LearningScreen() {
  const back = useBackLink({ to: '/music', label: 'Music' })
  return (
    <>
      <ScreenHeader back={back} title="Learning" />
      <EmptyNote>The Songs you're learning show here soon.</EmptyNote>
    </>
  )
}
