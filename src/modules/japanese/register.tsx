import type { Register } from './japanese'

// The Register's two scales (nando-server's ADR 0021), each 5 steps from -2 to 2 with 0 neutral:
// its name as VoiceOver reads it, the words at its two ends, and each step's name, lowest first.
const scales: { key: keyof Register; name: string; ends: [string, string]; steps: string[] }[] = [
  {
    key: 'medium',
    name: 'Spoken to written',
    ends: ['Spoken', 'Written'],
    steps: ['very spoken', 'spoken', 'neutral', 'written', 'very written'],
  },
  {
    key: 'formality',
    name: 'Casual to formal',
    ends: ['Casual', 'Formal'],
    steps: ['very casual', 'casual', 'neutral', 'formal', 'very formal'],
  },
]

const steps = [-2, -1, 0, 1, 2]

// A Word's Register: how spoken or written, and how casual or formal, it is, each as a track of 5
// segments between its two ends, with the rated step filled. Nothing at all for an Unrated Word: an
// empty track would read as neutral.
export function RegisterScales({ register, className = '' }: { register: Register | null | undefined; className?: string }) {
  if (!register) return null
  return (
    <div className={`flex w-full max-w-[340px] flex-col gap-2 ${className}`}>
      {scales.map(({ key, name, ends, steps: stepNames }) => {
        // A whole step from -2 to 2, so a value off the scale still fills a step and has a name.
        const value = Math.max(-2, Math.min(2, Math.round(register[key])))
        return (
          <div
            key={key}
            role="meter"
            aria-label={name}
            aria-valuemin={-2}
            aria-valuemax={2}
            aria-valuenow={value}
            aria-valuetext={stepNames[value + 2]}
            className="grid grid-cols-[4.25rem_1fr_4.25rem] items-center gap-2.5 text-[13px]"
          >
            {/* The end the Word leans to reads in ink, the other in sub. */}
            <span className={`text-left ${value < 0 ? 'font-semibold text-ink' : 'text-sub'}`}>{ends[0]}</span>
            <span className="flex gap-1">
              {steps.map((step) => (
                <span
                  key={step}
                  className={`h-2 flex-1 rounded-full ${step === value ? 'bg-accent' : step === 0 ? 'bg-sub/25' : 'bg-fill'}`}
                />
              ))}
            </span>
            <span className={`text-right ${value > 0 ? 'font-semibold text-ink' : 'text-sub'}`}>{ends[1]}</span>
          </div>
        )
      })}
    </div>
  )
}
