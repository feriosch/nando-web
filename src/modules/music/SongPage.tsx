import { useQuery } from '@tanstack/react-query'
import { useId, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { ApiError } from '../../core/api/client'
import { useApi } from '../../core/services'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { useBackLink } from '../../core/ui/cameFrom'
import { SectionHeader } from '../../core/ui/List'
import { EmptyNote, Notice } from '../../core/ui/Notice'
import { ScreenHeader } from '../../core/ui/ScreenHeader'
import { SegmentedControl } from '../../core/ui/SegmentedControl'
import { Chip, SongBadges } from './badges'
import { DecisionButtons, SkipSheet } from './Decide'
import { LinkButtons } from './links'
import { useDecide, useMoveProgress } from './songs'
import {
  skipReasonName,
  songKey,
  type KaraokeAvailability,
  type KeptProgress,
  type NoteLine,
  type Song,
  type SongNotes,
  type SongSummary,
} from './music'

// A Song's page, at /music/songs/:id: its title, artist, badges and links, its Karaoke Availability,
// where it stands for the Owner (to decide, its Progress, or why it was Skipped) and its Song Notes.
export function SongPage() {
  const { id = '' } = useParams()
  const api = useApi()
  const song = useQuery({ queryKey: songKey(id), queryFn: () => api.get<Song>(`/api/music/songs/${encodeURIComponent(id)}`) })
  const back = useBackLink({ to: '/music', label: 'Music' })

  if (!song.data) {
    return (
      <>
        <ScreenHeader back={back} />
        {song.isError &&
          (song.error instanceof ApiError && song.error.status === 404 ? (
            <EmptyNote>This Song is gone from Nando.</EmptyNote>
          ) : (
            <LoadProblem message="Couldn't load this Song." retry={() => song.refetch()} />
          ))}
      </>
    )
  }
  const s = song.data
  return (
    <>
      <ScreenHeader
        back={back}
        overline={s.titleReading && <span lang={s.language}>{s.titleReading}</span>}
        title={<span lang={s.language}>{s.title}</span>}
        subtitle={<span lang={s.language}>{s.artist}</span>}
      />
      <div className="mt-1">
        <SongBadges song={s}>
          <Availability karaoke={s.karaoke} />
        </SongBadges>
      </div>
      <LinkButtons links={s.links} />
      <Standing song={s} />
      <Notes notes={s.notes} language={s.language} />
    </>
  )
}

// DAM and JOYSOUND as badges, each only once checked.
function Availability({ karaoke }: { karaoke: KaraokeAvailability }) {
  const systems = [
    ['DAM', karaoke.dam],
    ['JOYSOUND', karaoke.joysound],
  ] as const
  return systems
    .filter(([, on]) => on !== null)
    .map(([name, on]) => <Chip key={name} label={on ? `On ${name}` : `Not on ${name}`} dim={!on} />)
}

const progressOptions: { value: KeptProgress; label: string }[] = [
  { value: 'learning', label: 'Learning' },
  { value: 'chorus', label: 'Chorus ✅' },
  { value: 'full', label: 'Full ⭐' },
]

// Where the Song stands: the three decisions while Suggested, the Progress control once kept, or
// the Skip Reason once Skipped.
function Standing({ song }: { song: Song }) {
  const id = useId()
  const { decide, isPending, problem: decideProblem } = useDecide()
  const [skipping, setSkipping] = useState<SongSummary | null>(null)
  const { move, problem: moveProblem } = useMoveProgress(song)
  return (
    <section aria-labelledby={id}>
      <SectionHeader id={id}>Progress</SectionHeader>
      {decideProblem && <Notice role="alert">{decideProblem}</Notice>}
      {moveProblem && <Notice role="alert">{moveProblem}</Notice>}
      {song.progress === 'suggested' && (
        <div className="my-2">
          <DecisionButtons title={song.title} isDisabled={isPending} onDecide={(decision) => decide(song, decision)} onSkip={() => setSkipping(song)} />
        </div>
      )}
      {(song.progress === 'learning' || song.progress === 'chorus' || song.progress === 'full') && (
        <div className="my-2">
          <SegmentedControl labelledBy={id} options={progressOptions} value={song.progress} onChange={move} />
        </div>
      )}
      {song.progress === 'skipped' && (
        <p className="my-2 rounded-[14px] bg-surface px-4 py-3 text-[17px]">
          {song.skip?.reason ? `Skipped · ${skipReasonName(song.skip.reason)}` : 'Skipped'}
          {song.skip?.note && <span className="mt-1 block text-[15px] text-sub">{song.skip.note}</span>}
        </p>
      )}
      <SkipSheet song={skipping} onClose={() => setSkipping(null)} onPick={(s, skipReason) => decide(s, { decision: 'skip', skipReason })} />
    </section>
  )
}

// The Song Notes: the gist, the chorus line by line, the verse highlight and the Japanese notes.
function Notes({ notes, language }: { notes: SongNotes; language: string }) {
  const id = useId()
  const chorusId = useId()
  return (
    <section aria-labelledby={id}>
      <SectionHeader id={id}>Song Notes</SectionHeader>
      <p className="my-2 rounded-[14px] bg-surface px-4 py-3 text-[17px] leading-relaxed">{notes.gist}</p>
      {notes.chorus.length > 0 && (
        <>
          <NotesHeader id={chorusId}>Chorus</NotesHeader>
          <ul aria-labelledby={chorusId} className="my-2 list-none divide-y-[0.5px] divide-line overflow-hidden rounded-[14px] bg-surface p-0">
            {notes.chorus.map((line, i) => (
              <li key={i} className="my-0 px-4 py-3">
                <Line line={line} language={language} />
              </li>
            ))}
          </ul>
        </>
      )}
      {notes.verse && (
        <NotesPart title="Verse highlight">
          <Line line={notes.verse} language={language} />
        </NotesPart>
      )}
      {notes.japanese && (
        <NotesPart title="Japanese notes">
          <p lang="ja" className="my-0 text-[17px] leading-relaxed whitespace-pre-line">
            {notes.japanese}
          </p>
        </NotesPart>
      )}
    </section>
  )
}

// A part of the Song Notes under its own heading, as a region.
function NotesPart({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <NotesHeader id={id}>{title}</NotesHeader>
      <div className="my-2 rounded-[14px] bg-surface px-4 py-3">{children}</div>
    </section>
  )
}

function NotesHeader({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3 id={id} className="mx-4 mt-4 mb-1 text-[15px] font-semibold text-ink">
      {children}
    </h3>
  )
}

// A line pointed to by its short quote, set apart (quoted, muted), above what it means.
function Line({ line, language }: { line: NoteLine; language: string }) {
  const [open, close] = language === 'ja' ? ['「', '」'] : ['“', '”']
  return (
    <>
      <q lang={language} className="block text-[15px] text-sub before:content-none after:content-none">
        {open}
        {line.quote}
        {close}
      </q>
      <span className="mt-0.5 block text-[17px] leading-snug">{line.meaning}</span>
    </>
  )
}
