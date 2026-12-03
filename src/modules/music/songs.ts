import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useApi } from '../../core/services'
import { useToday } from '../../core/today'
import {
  homeCardKey,
  inboxKey,
  learningKey,
  musicKey,
  songKey,
  tapProblem,
  type Decision,
  type KeptProgress,
  type MusicHomeCard,
  type Song,
  type SongSummary,
} from './music'

// The Music Home Card's counts and next Song Hunt; the Inbox reads the next Song Hunt from it too.
export function useHomeCard() {
  const api = useApi()
  return useQuery({ queryKey: homeCardKey, queryFn: () => api.get<MusicHomeCard>('/api/music/home-card') })
}

// The Owner Time Zone, once the settings have loaded.
export function useOwnerTimeZone(): string | undefined {
  return useToday().settings.data?.timeZone
}

// Decides a Suggested Song (POST /api/music/songs/{id}/decision). The Song leaves the Inbox at once,
// and comes back where it was if the call fails, with `problem` saying why. Then Music loads again,
// once no other decision is on its way, so a Song that changed meanwhile (409) shows as it is now.
export function useDecide() {
  const api = useApi()
  const { tap, isPending, problem } = useTapOffList<Decision>(inboxKey, ['music', 'decide'], (song, decision) =>
    api.post<Song>(`/api/music/songs/${encodeURIComponent(song.id)}/decision`, decision),
  )
  return { decide: tap, isPending, problem }
}

// Moves a Song at Learning up to Chorus (POST /api/music/songs/{id}/progress). It leaves Learning at
// once, and comes back where it was if the call fails, with `problem` saying why.
export function useLearnChorus() {
  const api = useApi()
  const { tap, problem } = useTapOffList<void>(learningKey, ['music', 'learn-chorus'], (song) =>
    api.post<Song>(`/api/music/songs/${encodeURIComponent(song.id)}/progress`, { progress: 'chorus' }),
  )
  return { learnChorus: (song: SongSummary) => tap(song), problem }
}

// A tap that takes a Song off the list at `listKey` at once, and puts it back where it was, before
// the Song that followed it, if `send` fails, with `problem` saying why. Then Music loads again, once
// no other such tap is on its way, so a Song that changed meanwhile (409) shows as it is now.
function useTapOffList<T>(listKey: string[], mutationKey: string[], send: (song: SongSummary, value: T) => Promise<Song>) {
  const queryClient = useQueryClient()
  const [problem, setProblem] = useState<string | null>(null)
  const mutation = useMutation({
    mutationKey,
    mutationFn: ({ song, value }: { song: SongSummary; value: T }) => send(song, value),
    onMutate: async ({ song }) => {
      setProblem(null)
      await queryClient.cancelQueries({ queryKey: listKey })
      const shown = queryClient.getQueryData<SongSummary[]>(listKey)
      const at = shown?.findIndex((s) => s.id === song.id) ?? -1
      // The Song after it, so it comes back before that one even if others left the list meanwhile.
      const nextId = at >= 0 ? (shown?.[at + 1]?.id ?? null) : null
      queryClient.setQueryData<SongSummary[]>(listKey, (shown) => shown?.filter((s) => s.id !== song.id))
      return { at, nextId }
    },
    onSuccess: (answer) => queryClient.setQueryData(songKey(answer.id), answer),
    onError: (error, { song }, context) => {
      const at = context?.at ?? -1
      if (at >= 0) {
        queryClient.setQueryData<SongSummary[]>(listKey, (shown) => {
          if (!shown || shown.some((s) => s.id === song.id)) return shown
          const next = context?.nextId ? shown.findIndex((s) => s.id === context.nextId) : -1
          const to = next >= 0 ? next : Math.min(at, shown.length)
          return [...shown.slice(0, to), song, ...shown.slice(to)]
        })
      }
      setProblem(tapProblem(error, song.title))
    },
    onSettled: () => {
      // This tap is still counted while it settles.
      if (queryClient.isMutating({ mutationKey }) <= 1) return queryClient.invalidateQueries({ queryKey: musicKey })
    },
  })
  return {
    tap: (song: SongSummary, value: T) => mutation.mutate({ song, value }),
    isPending: mutation.isPending,
    problem,
  }
}

// Moves a kept Song's Progress (POST /api/music/songs/{id}/progress), shown at once and put back if it
// fails, with `problem` saying why. Then Music loads again, so a Song that changed meanwhile (409)
// shows as it is now.
export function useMoveProgress(song: Song) {
  const api = useApi()
  const queryClient = useQueryClient()
  const [problem, setProblem] = useState<string | null>(null)
  const key = songKey(song.id)
  const moveKey = ['music', 'progress', song.id]
  // Whether this move is the only one on its way: it is still counted while it settles. While a later
  // move waits, its own Progress stays shown and Music doesn't load again under it.
  const isLast = () => queryClient.isMutating({ mutationKey: moveKey }) <= 1
  const mutation = useMutation({
    mutationKey: moveKey,
    mutationFn: (progress: KeptProgress) => api.post<Song>(`/api/music/songs/${encodeURIComponent(song.id)}/progress`, { progress }),
    // One move at a time, in the order tapped, so the server ends on the last one.
    scope: { id: `music-progress-${song.id}` },
    onMutate: async (progress) => {
      setProblem(null)
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<Song>(key)
      queryClient.setQueryData<Song>(key, (shown) => shown && { ...shown, progress })
      return { before }
    },
    onSuccess: (answer) => {
      if (isLast()) queryClient.setQueryData(key, answer)
    },
    onError: (error, _progress, context) => {
      if (isLast() && context?.before) queryClient.setQueryData(key, context.before)
      setProblem(tapProblem(error, song.title))
    },
    onSettled: () => {
      if (isLast()) return queryClient.invalidateQueries({ queryKey: musicKey })
    },
  })
  return { move: (progress: KeptProgress) => mutation.mutate(progress), problem }
}
