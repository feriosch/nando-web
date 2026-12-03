import { Icon } from '../../core/ui/Icon'

// Music's icon: a karaoke microphone, held at a slant.
export function MicIcon({ className }: { className?: string }) {
  return (
    <Icon className={className}>
      <circle cx="15" cy="9" r="5" />
      <path d="m11.5 5.5 7 7" />
      <path d="m11.6 12.4-7.3 7.3a1.4 1.4 0 0 0 2 2l7.3-7.3" />
    </Icon>
  )
}
