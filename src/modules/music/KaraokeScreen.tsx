import { useBackLink } from '../../core/ui/cameFrom'
import { EmptyNote } from '../../core/ui/Notice'
import { ScreenHeader } from '../../core/ui/ScreenHeader'

// The Karaoke List, at /music/karaoke: every Song at Chorus or Full, by language, filtered by Crowd.
// A stub until feriosch/nando-server#317 lists them.
export function KaraokeScreen() {
  const back = useBackLink({ to: '/music', label: 'Music' })
  return (
    <>
      <ScreenHeader back={back} title="Karaoke List" />
      <EmptyNote>The Songs you can sing show here soon.</EmptyNote>
    </>
  )
}
