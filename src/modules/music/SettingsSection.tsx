import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { apiBaseUrl } from '../../core/config'
import { useApi, useLeave } from '../../core/services'
import { useToday } from '../../core/today'
import { LoadProblem } from '../../core/shell/LoadProblem'
import { Button } from '../../core/ui/Button'
import { GroupedList, ListRow, SectionHeader } from '../../core/ui/List'
import { Notice } from '../../core/ui/Notice'
import { saveFooter } from '../../core/ui/saveFooter'
import { Sheet } from '../../core/ui/Sheet'
import { languageName, languageOrder, ownerDay, ownerTime, settingsKey, type MusicSettings } from './music'

// The Music Settings Section: Spotify, which the Owner connects and disconnects here, then the Song
// Hunts, the Learning Limit, the Mix Targets and the Taste Profile, which it only shows: the Owner
// changes them by telling the Music Assistant (feriosch/nando-server ADR 0022).
export function MusicSettingsSection() {
  const api = useApi()
  const settings = useQuery({ queryKey: settingsKey, queryFn: () => api.get<MusicSettings>('/api/music/settings') })
  // The Owner Time Zone, from Core's settings: without it, nothing here can be shown.
  const core = useToday().settings
  const timeZone = core.data?.timeZone
  const returned = useSpotifyReturn()
  const failed = (settings.isError && !settings.data) || (core.isError && !core.data)

  return (
    <>
      {/* Not once Spotify has been disconnected since. */}
      {returned === 'connected' && settings.data?.spotify.connected !== false && <Notice>Spotify is connected.</Notice>}
      {returned === 'failed' && (
        <Notice>Spotify didn't connect. Try again; if it keeps failing, Spotify isn't set up on the server yet.</Notice>
      )}
      {failed && (
        <LoadProblem
          message="Couldn't load the Music settings."
          retry={() => {
            if (settings.isError) void settings.refetch()
            if (core.isError) void core.refetch()
          }}
        />
      )}
      {settings.data && timeZone && (
        <>
          <Spotify spotify={settings.data.spotify} timeZone={timeZone} />
          <SongHunts settings={settings.data} />
          <TasteProfile profile={settings.data.tasteProfile} timeZone={timeZone} />
        </>
      )}
    </>
  )
}

// How the Owner came back from connecting Spotify (the callback's ?spotify=connected or failed), read
// once: the address drops it, so it isn't said again.
function useSpotifyReturn(): string | null {
  const [params, setParams] = useSearchParams()
  const [returned] = useState(() => params.get('spotify'))
  const has = params.has('spotify')
  useEffect(() => {
    if (!has) return
    setParams(
      (now) => {
        now.delete('spotify')
        return now
      },
      { replace: true },
    )
  }, [has, setParams])
  return returned
}

// Spotify: Connect while not connected, which leaves Nando for Spotify's consent page; once connected,
// since when, the last Playlist Sync and Disconnect, which asks first.
function Spotify({ spotify, timeZone }: { spotify: MusicSettings['spotify']; timeZone: string }) {
  const api = useApi()
  const leave = useLeave()
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const disconnect = useMutation({
    mutationFn: () => api.post('/api/music/spotify/disconnect'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKey }),
  })
  const { lastSync } = spotify

  return (
    <>
      <SectionHeader as="h3">Spotify</SectionHeader>
      {!spotify.connected && (
        <>
          <GroupedList footer="Nando keeps two private playlists in your Spotify: Nando Inbox and Nando Karaoke.">
            <ListRow className="text-[17px]">
              <span>Playlists</span>
              <span className="text-sub">Not connected</span>
            </ListRow>
            {/* Such as Spotify revoking Nando's access, which disconnects it: why, and to connect again. */}
            {lastSync?.ok === false && (
              <FailedSync at={lastSync.at} error={lastSync.error} timeZone={timeZone} />
            )}
          </GroupedList>
          <div className="mt-3 flex justify-end">
            {/* The connect route answers with a redirect to Spotify, so it is a page to go to, not a fetch. */}
            <Button variant="accent" onPress={() => leave(`${apiBaseUrl}/api/music/spotify/connect`)}>
              Connect Spotify
            </Button>
          </div>
        </>
      )}
      {spotify.connected && (
        <>
          <GroupedList footer={saveFooter(false, disconnect.isError ? "Couldn't disconnect Spotify." : null)}>
            <ListRow className="text-[17px]">
              <span>{spotify.connectedAt ? `Connected since ${ownerDay(spotify.connectedAt, timeZone)}` : 'Connected'}</span>
            </ListRow>
            {lastSync?.ok !== false ? (
              <ListRow className="text-[17px]">
                <span>Last Playlist Sync</span>
                <span className="text-sub tabular-nums">{lastSync ? ownerTime(lastSync.at, timeZone) : 'Not yet'}</span>
              </ListRow>
            ) : (
              <FailedSync at={lastSync.at} error={lastSync.error} timeZone={timeZone} />
            )}
          </GroupedList>
          <div className="mt-3 flex justify-end">
            <Button onPress={() => setAsking(true)}>Disconnect</Button>
          </div>
        </>
      )}
      <Sheet isOpen={asking} onOpenChange={setAsking} title="Disconnect Spotify?" role="alertdialog">
        <p className="mt-0 mb-5 text-[17px]">Nando stops keeping your playlists until you connect again. The playlists stay in Spotify.</p>
        <div className="flex gap-3">
          <Button className="flex-1" onPress={() => setAsking(false)}>
            Cancel
          </Button>
          <Button
            variant="accent"
            className="flex-1"
            onPress={() => {
              setAsking(false)
              disconnect.mutate()
            }}
          >
            Disconnect
          </Button>
        </div>
      </Sheet>
    </>
  )
}

// A grouped-list row whose value is too long to sit beside its label, so it goes under it.
const stackedRowClasses = 'flex min-h-[52px] flex-col justify-center gap-0.5 px-4 py-3 text-[17px]'

// A Playlist Sync that failed: when, and why.
function FailedSync({ at, error, timeZone }: { at: string; error: string; timeZone: string }) {
  return (
    <div className={stackedRowClasses}>
      <span>Last Playlist Sync</span>
      <span className="text-[15px] text-sub">
        Failed {ownerTime(at, timeZone)}: {error}
      </span>
    </div>
  )
}

// The Song Hunts, the Learning Limit and the Mix Targets, as text.
function SongHunts({ settings }: { settings: MusicSettings }) {
  const { songHunt, learningLimit, mixTargets } = settings
  const { classicShare } = mixTargets
  return (
    <>
      <SectionHeader as="h3">Song Hunts</SectionHeader>
      <GroupedList>
        <ListRow className="text-[17px]">
          <span>Song Hunts</span>
          <span className="text-right text-sub tabular-nums">{songHunt.enabled ? huntSchedule(songHunt) : 'Off'}</span>
        </ListRow>
        <ListRow className="text-[17px]">
          <span>Learning Limit</span>
          <span className="text-sub tabular-nums">{learningLimit}</span>
        </ListRow>
        <div className={stackedRowClasses}>
          <span>Mix Targets</span>
          <span className="text-[15px] text-sub tabular-nums">
            {languageOrder.map((language) => `${mixTargets.languages[language]}% ${languageName(language)}`).join(' · ')}
          </span>
          <span className="text-[15px] text-sub tabular-nums">
            {classicShare}% Classic · {100 - classicShare}% Trending
          </span>
        </div>
      </GroupedList>
    </>
  )
}

// When Song Hunts come, such as "Weekly, Thursday at 20:00".
function huntSchedule({ cadence, weekday, time }: MusicSettings['songHunt']): string {
  const day = weekday.charAt(0).toUpperCase() + weekday.slice(1)
  return `${cadence === 'fortnightly' ? 'Every other week' : 'Weekly'}, ${day} at ${time}`
}

// The Taste Profile, Claude's summary of what the Owner likes, and when it was last updated.
function TasteProfile({ profile, timeZone }: { profile: MusicSettings['tasteProfile']; timeZone: string }) {
  return (
    <>
      <SectionHeader as="h3">Taste Profile</SectionHeader>
      <GroupedList footer="To change these, tell the Music Assistant.">
        <div className="px-4 py-3">
          <p className="my-0 text-[17px] leading-relaxed whitespace-pre-line">
            {profile.text || 'Nothing yet: it grows from your Skips and what you tell the Music Assistant.'}
          </p>
          {profile.updatedAt && <p className="mt-1 mb-0 text-[15px] text-sub">Updated {ownerDay(profile.updatedAt, timeZone)}</p>}
        </div>
      </GroupedList>
    </>
  )
}
