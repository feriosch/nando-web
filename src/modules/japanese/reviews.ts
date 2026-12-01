import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi } from '../../core/services'
import type { Register } from './japanese'

// Reviews: the Owner reviewing their Cards in a Deck, as nando-server's internal/japanese/API.md
// documents them (ADR 0018).

// The two Decks: Recognition shows the Word, Production its meaning.
export type DeckName = 'recognition' | 'production'

export const deckNames: DeckName[] = ['recognition', 'production']

export function isDeckName(name: string | undefined): name is DeckName {
  return name === 'recognition' || name === 'production'
}

// Each Deck as the Owner reads it.
export const deckTitles: Record<DeckName, string> = { recognition: 'Recognition', production: 'Production' }

export type Grade = 'again' | 'hard' | 'good' | 'easy'

export const grades: Grade[] = ['again', 'hard', 'good', 'easy']

// One of a Card's Word Links or Hints.
export type Related = {
  kind: string
  // The other Word's spelling or the Hint's text; on the Production front, with the Kanji it shares
  // with the Word masked as ■.
  word: string
  // The other Word's JLPT level, such as "N2".
  level: string | null
  nuanceTags: string[]
  note: string | null
}

// What one side of a Card shows: a field it doesn't show is null, or [] for a list.
export type CardSide = {
  word: string | null
  reading: string | null
  definition: string | null
  // Its parts of speech as the Benkyo cards wrote them, such as "名、する".
  type: string | null
  // The Word Tags the Benkyo cards showed on their own: common, jlpt_n1, expression, onomatopoeic,
  // transitive and intransitive.
  flags: string[]
  // Its other Word Tags.
  usage: string[]
  sentence: string | null
  translation: string | null
  notes: string | null
  related: Related[]
  // The Word's JLPT level, such as "N2", on the back only.
  level: string | null
  // The Word's Register, on the backs and the Production front; null on the Recognition front and
  // while the Word is Unrated.
  register: Register | null
}

export type Card = {
  id: string
  wordId: string
  deck: DeckName
  state: 'new' | 'learning' | 'review' | 'relearning'
  // When each grade would make the Card due next, and the interval for its button, such as "4d".
  grades: Record<Grade, { due: string; label: string }>
  front: CardSide
  back: CardSide
  // Null unless the Card is a Leech: forgotten 8 times, or 4 more since Claude last improved its
  // Word for it. `wordRequest` is the open improve Word Request asked for it, or null.
  leech: { wordRequest: string | null } | null
  // The open improve Word Request naming this Card's Deck, Leech or not, or null.
  wordRequest: string | null
}

// A Deck as GET /api/japanese/decks/{deck}/next answers it: its next Card, or null when there is
// none for now, and how the Review Day stands.
export type Deck = {
  reviewDay: string
  card: Card | null
  due: number
  newLeft: number
  reviewed: number
  // When the next learning Card is due, when `card` is null but one is due later this Review Day.
  nextAt: string | null
}

export const deckKey = (deck: DeckName) => ['japanese', 'decks', deck]

// The Deck's next Card, loaded again when a screen showing it opens, but not when Nando comes back
// to the foreground or online, so a Card being looked at never changes under the Owner; grading
// and Undo answer the Deck afresh.
export function useDeck(deck: DeckName) {
  const api = useApi()
  return useQuery({
    queryKey: deckKey(deck),
    queryFn: () => api.get<Deck>(`/api/japanese/decks/${deck}/next`),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

// Grades a Card; the Deck as the server then answers it replaces the one on screen.
export function useGrade(deck: DeckName) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    // A load of the Deck sent before the grade would answer with the Card before it.
    onMutate: () => queryClient.cancelQueries({ queryKey: deckKey(deck) }),
    mutationFn: ({ card, grade }: { card: Card; grade: Grade }) =>
      api.post<Deck>(`/api/japanese/cards/${encodeURIComponent(card.id)}/reviews`, { grade }),
    onSuccess: (answer) => {
      queryClient.setQueryData(deckKey(deck), answer)
      void queryClient.invalidateQueries({ queryKey: homeCardKey })
    },
  })
}

// Undoes the Deck's last grade, which shows that Card again.
export function useUndo(deck: DeckName) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    onMutate: () => queryClient.cancelQueries({ queryKey: deckKey(deck) }),
    mutationFn: () => api.post<Deck>(`/api/japanese/decks/${deck}/undo`),
    onSuccess: (answer) => {
      queryClient.setQueryData(deckKey(deck), answer)
      void queryClient.invalidateQueries({ queryKey: homeCardKey })
    },
  })
}

// One Deck on the Japanese Home Card, counted as the Deck's next Card counts it.
export type DeckCount = { due: number; newLeft: number; reviewed: number }

// What GET /api/japanese/home-card answers: how each Deck stands this Review Day.
export type HomeCard = { reviewDay: string; decks: Record<DeckName, DeckCount> }

export const homeCardKey = ['japanese', 'home-card']

export function useHomeCard() {
  const api = useApi()
  return useQuery({ queryKey: homeCardKey, queryFn: () => api.get<HomeCard>('/api/japanese/home-card') })
}

// How the Owner reviews: each Deck's new Cards per Review Day, 0 to 50, and FSRS's desired
// retention, 0.70 to 0.97.
export type ReviewSettings = { newCards: Record<DeckName, number>; desiredRetention: number }

export const reviewSettingsKey = ['japanese', 'settings']
