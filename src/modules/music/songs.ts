import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useApi } from '../../core/services'
import { useToday } from '../../core/today'
import {
  homeCardKey,
  inboxKey,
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

const decideKey = ['music', 'decide']

// Decides a Suggested Song (POST /api/music/songs/{id}/decision). The Song leaves the Inbox at once,
// and comes back where it was if the call fails, with `problem` saying why. Then Music loads again,
// once no other decision is on its way, so a Song that changed meanwhile (409) shows as it is now.
export function useDecide() {
  const api = useApi()
  const queryClient = useQueryClient()
  const [problem, setProblem] = useState<string | null>(null)
  const mutation = useMutation({
    mutationKey: decideKey,
    mutationFn: ({ song, decision }: { song: SongSummary; decision: Decision }) =>
      api.post<Song>(`/api/music/songs/${encodeURIComponent(song.id)}/decision`, decision),
    onMutate: async ({ song }) => {
      setProblem(null)
      await queryClient.cancelQueries({ queryKey: inboxKey })
      const at = queryClient.getQueryData<SongSummary[]>(inboxKey)?.findIndex((s) => s.id === song.id) ?? -1
      queryClient.setQueryData<SongSummary[]>(inboxKey, (shown) => shown?.filter((s) => s.id !== song.id))
      return { at }
    },
    onSuccess: (answer) => queryClient.setQueryData(songKey(answer.id), answer),
    onError: (error, { song }, context) => {
      const at = context?.at ?? -1
      if (at >= 0) {
        queryClient.setQueryData<SongSummary[]>(inboxKey, (shown) =>
          shown && !shown.some((s) => s.id === song.id) ? [...shown.slice(0, at), song, ...shown.slice(at)] : shown,
        )
      }
      setProblem(tapProblem(error, song.title))
    },
    onSettled: () => {
      // This decision is still counted while it settles.
      if (queryClient.isMutating({ mutationKey: decideKey }) <= 1) return queryClient.invalidateQueries({ queryKey: musicKey })
    },
  })
  return {
    decide: (song: SongSummary, decision: Decision) => mutation.mutate({ song, decision }),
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
  const mutation = useMutation({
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
    onSuccess: (answer) => queryClient.setQueryData(key, answer),
    onError: (error, _progress, context) => {
      if (context?.before) queryClient.setQueryData(key, context.before)
      setProblem(tapProblem(error, song.title))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: musicKey }),
  })
  return { move: (progress: KeptProgress) => mutation.mutate(progress), problem }
}
