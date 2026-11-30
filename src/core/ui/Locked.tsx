import type { ReactNode } from 'react'

// Something on view but out of use while `locked`: dimmed, not tappable or focusable, and hidden from
// VoiceOver, keeping its place on the screen. Settings' forms wait like this for settings loaded since
// Settings came on view (useLoadedSinceOnView, ADR 0019).
export function Locked({ locked, children }: { locked: boolean; children: ReactNode }) {
  return (
    <div inert={locked} aria-hidden={locked || undefined} className={`transition-opacity ${locked ? 'opacity-50' : ''}`}>
      {children}
    </div>
  )
}
