import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeApi, fakeConnection, noPush, renderApp, type Answer, type Answers } from '../../test/app'
import { japanese } from '.'

// The Review API's shapes, as nando-server's internal/japanese/API.md documents them.
type Related = { kind: string; word: string; level: string | null; nuanceTags: string[]; note: string | null }
type Side = {
  word: string | null
  reading: string | null
  definition: string | null
  type: string | null
  flags: string[]
  usage: string[]
  sentence: string | null
  translation: string | null
  notes: string | null
  related: Related[]
  level?: string | null
  register?: { medium: number; formality: number } | null
}
type Card = {
  id: string
  wordId: string
  deck: 'recognition' | 'production'
  state: string
  grades: Record<'again' | 'hard' | 'good' | 'easy', { due: string; label: string }>
  front: Side
  back: Side
  leech?: { wordRequest: string | null } | null
  wordRequest?: string | null
}
type Deck = { reviewDay: string; card: Card | null; due: number; newLeft: number; reviewed: number; nextAt: string | null }

const none: Side = {
  word: null,
  reading: null,
  definition: null,
  type: null,
  flags: [],
  usage: [],
  sentence: null,
  translation: null,
  notes: null,
  related: [],
}

const ichisouBack: Side = {
  word: '一層',
  reading: 'いっそう',
  definition: 'aún más',
  type: '副',
  flags: ['common'],
  usage: ['formal'],
  sentence: '雨が一層強くなった。',
  translation: 'La lluvia se hizo aún más fuerte.',
  notes: 'Más formal que もっと.',
  related: [{ kind: 'synonym', word: '一段と', level: 'N2', nuanceTags: ['casual'], note: 'más coloquial' }],
  level: 'N2',
}

const grades: Card['grades'] = {
  again: { due: '2026-11-29T20:01:00+09:00', label: '1m' },
  hard: { due: '2026-11-29T20:06:00+09:00', label: '6m' },
  good: { due: '2026-11-29T20:10:00+09:00', label: '10m' },
  easy: { due: '2026-12-07T20:00:00+09:00', label: '8d' },
}

const ichisou: Card = {
  id: 'c1',
  wordId: 'w1',
  deck: 'recognition',
  state: 'new',
  grades,
  front: { ...none, word: '一層' },
  back: ichisouBack,
}

const ashiato: Card = {
  id: 'c2',
  wordId: 'w2',
  deck: 'recognition',
  state: 'review',
  grades,
  front: { ...none, word: '足跡' },
  back: { ...none, word: '足跡', reading: 'あしあと', definition: 'huella' },
}

const ichisouProduction: Card = {
  ...ichisou,
  id: 'c3',
  deck: 'production',
  front: {
    ...none,
    definition: 'aún más',
    type: '副',
    flags: ['common'],
    usage: ['formal'],
    notes: 'Más formal que もっと.',
    related: [{ kind: 'synonym', word: '■段と', level: 'N2', nuanceTags: ['casual'], note: null }],
  },
}

function deck(card: Card | null, fields: Partial<Deck> = {}): Deck {
  return { reviewDay: '2026-11-29', card, due: 3, newLeft: 7, reviewed: 0, nextAt: null, ...fields }
}

function ok(body: unknown): Answer {
  return { status: 200, body }
}

function renderReview(path: string, answers: Answers) {
  const fake = fakeApi({
    'GET /api/japanese/word-requests': ok([]),
    'GET /api/settings': ok({ timeZone: 'Asia/Tokyo', heightCm: null }),
    ...answers,
  })
  const router = renderApp(path, fake.api, noPush, [japanese])
  return { ...fake, router }
}

// What the Card on screen says, as a screen reader would go through it.
function cardText(): string {
  return screen.getByRole('region', { name: 'Card' }).textContent ?? ''
}

describe('Review', () => {
  it('shows the front, flips to the back, and grades the Card', async () => {
    const user = userEvent.setup()
    const { sent } = renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
      'POST /api/japanese/cards/c1/reviews': { status: 201, body: deck(ashiato, { reviewed: 1, newLeft: 6 }) },
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'Recognition' })).toBeInTheDocument()
    expect(await screen.findByText('3 due · 7 new · 0 reviewed')).toBeInTheDocument()
    await waitFor(() => expect(cardText()).toBe('一層'))
    expect(screen.queryByRole('button', { name: /Good/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show answer' }))

    const text = cardText()
    for (const part of ['一層', 'いっそう', 'aún más', '副', 'common', 'formal', '雨が一層強くなった。', 'La lluvia se hizo aún más fuerte.', 'Más formal que もっと.', '一段と', 'N2', 'casual', 'más coloquial']) {
      expect(text).toContain(part)
    }
    const buttons = within(screen.getByRole('group', { name: 'Grade' })).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['Again1m', 'Hard6m', 'Good10m', 'Easy8d'])

    await user.click(screen.getByRole('button', { name: 'Good, 10m' }))

    await waitFor(() => expect(cardText()).toBe('足跡'))
    expect(sent.filter((s) => s.method === 'POST')).toEqual([{ method: 'POST', path: '/api/japanese/cards/c1/reviews', body: { grade: 'good' } }])
    expect(screen.getByText('3 due · 6 new · 1 reviewed')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show answer' })).toBeInTheDocument()
  })

  it('grades once however fast the button is tapped', async () => {
    const user = userEvent.setup()
    let release: () => void = () => {}
    const { sent } = renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
      'POST /api/japanese/cards/c1/reviews': () =>
        new Promise((resolve) => {
          release = () => resolve({ status: 201, body: deck(ashiato) })
        }),
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    const good = screen.getByRole('button', { name: 'Good, 10m' })
    await user.click(good)
    await user.click(good)
    release()

    await waitFor(() => expect(cardText()).toBe('足跡'))
    expect(sent.filter((s) => s.method === 'POST')).toHaveLength(1)
  })

  it('undoes the last grade, showing that Card again', async () => {
    const user = userEvent.setup()
    const { sent } = renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
      'POST /api/japanese/cards/c1/reviews': { status: 201, body: deck(ashiato) },
      'POST /api/japanese/decks/recognition/undo': ok(deck(ichisou)),
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Easy, 8d' }))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))

    await waitFor(() => expect(cardText()).toBe('一層'))
    expect(sent.at(-1)).toEqual({ method: 'POST', path: '/api/japanese/decks/recognition/undo', body: undefined })
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show answer' })).toBeInTheDocument()
  })

  it('says when the Deck is done for the Review Day', async () => {
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(null, { due: 0, newLeft: 0, reviewed: 40 })),
    })

    expect(await screen.findByText('All done for this Review Day.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Card' })).not.toBeInTheDocument()
  })

  it('says when the next learning Card is due', async () => {
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(null, { nextAt: '2026-11-29T12:45:00Z' })),
    })

    // 12:45 UTC is 21:45 in Tokyo, the Owner Time Zone.
    expect(await screen.findByText('Next Card at 21:45.')).toBeInTheDocument()
  })

  it('keeps the Card when a grade fails, to try again', async () => {
    const user = userEvent.setup()
    let fail = true
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
      'POST /api/japanese/cards/c1/reviews': () => (fail ? { status: 500 } : { status: 201, body: deck(ashiato) }),
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    await user.click(screen.getByRole('button', { name: 'Hard, 6m' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save that grade. Grade it again.")
    expect(cardText()).toContain('aún más')
    fail = false
    await user.click(screen.getByRole('button', { name: 'Hard, 6m' }))
    await waitFor(() => expect(cardText()).toBe('足跡'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a Production Card meaning first, with the shared Kanji masked, and the Word once flipped', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/production', {
      'GET /api/japanese/decks/production/next': ok(deck({ ...ichisouProduction })),
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'Production' })).toBeInTheDocument()
    await waitFor(() => expect(cardText()).toContain('aún más'))
    const front = cardText()
    expect(front).toContain('■段と')
    expect(front).not.toContain('一層')
    expect(front).not.toContain('más coloquial')

    await user.click(screen.getByRole('button', { name: 'Show answer' }))

    const back = cardText()
    expect(back).toContain('一層')
    expect(back).toContain('いっそう')
    expect(back).toContain('一段と')
    expect(back).toContain('más coloquial')
    expect(back).not.toContain('■')
  })

  it('keeps Undo when it fails, to try again, and clears the problem once something works', async () => {
    const user = userEvent.setup()
    let undoFails = true
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
      'POST /api/japanese/cards/c1/reviews': { status: 201, body: deck(ashiato) },
      'POST /api/japanese/decks/recognition/undo': () => (undoFails ? { status: 500 } : ok(deck(ichisou))),
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))
    await user.click(screen.getByRole('button', { name: 'Good, 10m' }))

    await user.click(await screen.findByRole('button', { name: 'Undo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't undo. Try again.")
    undoFails = false
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(cardText()).toBe('一層'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says when Undo fails on the done screen', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
      'POST /api/japanese/cards/c1/reviews': { status: 201, body: deck(null) },
      'POST /api/japanese/decks/recognition/undo': { status: 409, body: 'nothing to undo' },
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))
    await user.click(screen.getByRole('button', { name: 'Good, 10m' }))
    await screen.findByText('All done for this Review Day.')

    await user.click(screen.getByRole('button', { name: 'Undo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't undo. Try again.")
    // Nothing left to undo: the server said so.
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })

  it('keeps a flipped Card flipped when the Deck loads again with it, as after the connection comes back', async () => {
    const user = userEvent.setup()
    const connection = fakeConnection({ online: true })
    let loads = 0
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': () => {
        loads++
        // The same Card, its due times a little later, as a reload a moment after answers it.
        return ok(deck({ ...ichisou, grades: { ...grades, again: { due: `2026-11-29T20:0${loads}:00+09:00`, label: '1m' } } }))
      },
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    connection.goOffline()
    connection.goOnline()

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.getByRole('group', { name: 'Grade' })).toBeInTheDocument()
    expect(cardText()).toContain('aún más')
  })

  it('reads the Card out apart from the button that flips it', async () => {
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
    })

    const showAnswer = await screen.findByRole('button', { name: 'Show answer' })
    expect(within(showAnswer).queryByRole('region')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Card' })).toHaveTextContent('一層')
  })

  it('keeps the graded Deck when a reload sent before the grade answers after it', async () => {
    const user = userEvent.setup()
    let release: () => void = () => {}
    let loads = 0
    renderReview('/japanese', {
      'GET /api/japanese/decks/recognition/next': () => {
        loads++
        if (loads === 1) return ok(deck(ichisou))
        // Opening the Deck loads it again; this answer, from before the grade, comes late.
        return new Promise((resolve) => {
          release = () => resolve(ok(deck(ichisou)))
        })
      },
      'GET /api/japanese/decks/production/next': ok(deck(null)),
      'POST /api/japanese/cards/c1/reviews': { status: 201, body: deck(ashiato, { reviewed: 1 }) },
    })
    const review = await screen.findByRole('list', { name: 'Review' })
    await waitFor(() => expect(within(review).getByRole('link', { name: /Recognition/ })).toHaveTextContent('3 due'))
    await user.click(within(review).getByRole('link', { name: /Recognition/ }))
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))
    await user.click(screen.getByRole('button', { name: 'Good, 10m' }))
    await waitFor(() => expect(cardText()).toBe('足跡'))

    release()

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(cardText()).toBe('足跡')
    expect(screen.getByText('3 due · 7 new · 1 reviewed')).toBeInTheDocument()
  })

  it('opens each Deck from Japanese search, with what is due', async () => {
    const user = userEvent.setup()
    renderReview('/japanese', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou, { due: 12, newLeft: 7 })),
      'GET /api/japanese/decks/production/next': ok(deck(null, { due: 0, newLeft: 0 })),
    })

    const review = await screen.findByRole('list', { name: 'Review' })
    await waitFor(() => expect(within(review).getAllByRole('link').map((l) => l.textContent)).toEqual(['Recognition12 due · 7 new', 'ProductionDone']))

    await user.click(within(review).getByRole('link', { name: /Recognition/ }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Recognition' })).toBeInTheDocument()
  })
})

describe("A Card's JLPT level", () => {
  it('shows on the answer only', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/production', {
      'GET /api/japanese/decks/production/next': ok(deck({ ...ichisouProduction, back: { ...ichisouBack, level: 'N1' } })),
    })

    await screen.findByRole('button', { name: 'Show answer' })
    expect(screen.queryByText('JLPT N1')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show answer' }))

    expect(within(screen.getByRole('region', { name: 'Card' })).getByText('JLPT N1')).toBeInTheDocument()
  })

  it('stands in for the jlpt_n1 Word Tag on the answer', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...ichisou, back: { ...ichisouBack, flags: ['common', 'jlpt_n1'], level: 'N1' } })),
    })

    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    const card = within(screen.getByRole('region', { name: 'Card' }))
    expect(card.getByText('JLPT N1')).toBeInTheDocument()
    expect(card.queryByText('jlpt n1')).not.toBeInTheDocument()
    expect(card.getByText('common')).toBeInTheDocument()
  })
})

describe("A Card's Register", () => {
  const register = { medium: 1, formality: 2 }
  const scales = () =>
    within(screen.getByRole('region', { name: 'Card' }))
      .queryAllByRole('meter')
      .map((meter) => `${meter.getAttribute('aria-label')}: ${meter.getAttribute('aria-valuetext')}`)

  it('shows on the answer of a Recognition Card, not its front', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...ichisou, back: { ...ichisouBack, register } })),
    })

    await screen.findByRole('button', { name: 'Show answer' })
    expect(scales()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Show answer' }))

    expect(scales()).toEqual(['Spoken to written: written', 'Casual to formal: very formal'])
  })

  it('shows on the front of a Production Card, and once on its answer', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/production', {
      'GET /api/japanese/decks/production/next': ok(
        deck({ ...ichisouProduction, front: { ...ichisouProduction.front, register }, back: { ...ichisouBack, register } }),
      ),
    })

    await screen.findByRole('button', { name: 'Show answer' })
    expect(scales()).toEqual(['Spoken to written: written', 'Casual to formal: very formal'])
    await user.click(screen.getByRole('button', { name: 'Show answer' }))

    expect(scales()).toEqual(['Spoken to written: written', 'Casual to formal: very formal'])
  })

  it('shows nothing for an Unrated Word', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...ichisou, back: { ...ichisouBack, register: null } })),
    })

    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    expect(scales()).toEqual([])
  })
})

describe('A Leech', () => {
  const leech: Card = { ...ichisou, state: 'review' }

  it('carries a badge, and asks Claude to improve its Word from the back', async () => {
    const user = userEvent.setup()
    const { sent } = renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...leech, leech: { wordRequest: null } })),
      'POST /api/japanese/word-requests': { status: 201, body: { id: 'r9', text: '一層', kind: 'improve', group: null, wordId: 'w1', state: 'pending', attempts: 0, answer: null, summary: null, suggestions: [], question: null, choices: [], decks: ['recognition'] } },
    })

    expect(await screen.findByText('Leech')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask Claude to improve' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show answer' }))
    expect(screen.getByText('Leech')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ask Claude to improve' }))

    expect(await screen.findByText('Asked Claude')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask Claude to improve' })).not.toBeInTheDocument()
    expect(sent.find((s) => s.method === 'POST')).toEqual({
      method: 'POST',
      path: '/api/japanese/word-requests',
      body: { kind: 'improve', wordId: 'w1', deck: 'recognition' },
    })
    // Grading still works.
    expect(screen.getByRole('button', { name: 'Good, 10m' })).toBeEnabled()
  })

  it('says Claude was asked when a Word Request is open for it', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...leech, leech: { wordRequest: 'r9' }, wordRequest: 'r9' })),
    })

    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    expect(screen.getByText('Asked Claude')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask Claude to improve' })).not.toBeInTheDocument()
  })

  it('has no badge on a Card that is not one', async () => {
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...ichisou, leech: null })),
    })

    await screen.findByRole('button', { name: 'Show answer' })
    expect(screen.queryByText('Leech')).not.toBeInTheDocument()
  })

  it('says when Claude could not be asked, and asks again', async () => {
    const user = userEvent.setup()
    let fails = true
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...leech, leech: { wordRequest: null } })),
      'POST /api/japanese/word-requests': () =>
        fails
          ? { status: 500 }
          : { status: 201, body: { id: 'r9', text: '一層', kind: 'improve', group: null, wordId: 'w1', state: 'pending', attempts: 0, answer: null, summary: null, suggestions: [], question: null, choices: [], decks: ['recognition'] } },
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    await user.click(screen.getByRole('button', { name: 'Ask Claude to improve' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't ask Claude.")

    fails = false
    await user.click(screen.getByRole('button', { name: 'Ask Claude to improve' }))
    expect(await screen.findByText('Asked Claude')).toBeInTheDocument()
  })
})

describe('Asking Claude to improve a Card', () => {
  const asked = { id: 'r9', text: '一層', kind: 'improve', group: null, wordId: 'w1', state: 'pending', attempts: 0, answer: null, summary: null, suggestions: [], question: null, choices: [], decks: ['production'] }

  it('is offered on the answer of any Card, naming its direction', async () => {
    const user = userEvent.setup()
    const { sent } = renderReview('/japanese/review/production', {
      'GET /api/japanese/decks/production/next': ok(deck({ ...ichisouProduction, leech: null, wordRequest: null })),
      'POST /api/japanese/word-requests': { status: 201, body: asked },
    })

    await screen.findByRole('button', { name: 'Show answer' })
    expect(screen.queryByRole('button', { name: 'Ask Claude to improve' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show answer' }))
    await user.click(screen.getByRole('button', { name: 'Ask Claude to improve' }))

    expect(await screen.findByText('Asked Claude')).toBeInTheDocument()
    expect(screen.queryByText('Leech')).not.toBeInTheDocument()
    expect(sent.find((s) => s.method === 'POST')).toEqual({
      method: 'POST',
      path: '/api/japanese/word-requests',
      body: { kind: 'improve', wordId: 'w1', deck: 'production' },
    })
  })

  it('says Claude was asked when a Word Request names the Card', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...ichisou, leech: null, wordRequest: 'r9' })),
    })

    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    expect(screen.getByText('Asked Claude')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ask Claude to improve' })).not.toBeInTheDocument()
  })

  it('keeps saying so when the Card is shown again', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...ichisou, leech: null, wordRequest: null })),
      'POST /api/japanese/word-requests': { status: 201, body: { ...asked, decks: ['recognition'] } },
      // Again brings the same Card back, now named by the Word Request.
      'POST /api/japanese/cards/c1/reviews': ok(deck({ ...ichisou, leech: null, wordRequest: 'r9' }, { reviewed: 1 })),
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))
    await user.click(screen.getByRole('button', { name: 'Ask Claude to improve' }))
    await screen.findByText('Asked Claude')

    await user.click(screen.getByRole('button', { name: 'Again, 1m' }))
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    expect(screen.getByText('Asked Claude')).toBeInTheDocument()
  })

  it('keeps saying so on coming back, before the Deck loads again', async () => {
    const user = userEvent.setup()
    let loads = 0
    const { router } = renderReview('/japanese/review/recognition', {
      // Only the first load answers; coming back, the Card on screen is the one kept from before.
      'GET /api/japanese/decks/recognition/next': () =>
        loads++ === 0 ? ok(deck({ ...ichisou, leech: null, wordRequest: null })) : new Promise<Answer>(() => {}),
      'GET /api/japanese/decks/production/next': ok(deck(null)),
      'POST /api/japanese/word-requests': { status: 201, body: { ...asked, decks: ['recognition'] } },
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))
    await user.click(screen.getByRole('button', { name: 'Ask Claude to improve' }))
    await screen.findByText('Asked Claude')

    await router.navigate('/japanese')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Card' })).not.toBeInTheDocument())
    await router.navigate('/japanese/review/recognition')
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    expect(screen.getByText('Asked Claude')).toBeInTheDocument()
  })
})

describe('Flipping a Card', () => {
  // jsdom's own, if it has one: a test stubs it.
  const jsdomAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
  afterEach(() => {
    vi.unstubAllGlobals()
    if (jsdomAnimate) Object.defineProperty(Element.prototype, 'animate', jsdomAnimate)
    else Reflect.deleteProperty(Element.prototype, 'animate')
  })

  // Stubs the Web Animations API: each animation finishes when the test says so.
  function stubAnimations() {
    const finish: (() => void)[] = []
    const animate = vi.fn(() => ({ finished: new Promise<void>((resolve) => finish.push(resolve)) }))
    Element.prototype.animate = animate as unknown as Element['animate']
    return { animate, finish }
  }

  it('turns the Card over before showing its answer', async () => {
    const user = userEvent.setup()
    const { animate, finish } = stubAnimations()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
    })

    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    expect(animate).toHaveBeenCalledTimes(1)
    expect(cardText()).toBe('一層')
    expect(screen.queryByRole('button', { name: /Good/ })).not.toBeInTheDocument()
    // A second tap while it turns does nothing more.
    await user.click(screen.getByRole('button', { name: 'Show answer' }))
    expect(animate).toHaveBeenCalledTimes(1)

    finish[0]()

    expect(await screen.findByRole('button', { name: 'Good, 10m' })).toBeInTheDocument()
    expect(cardText()).toContain('aún más')
    // Its answer turns in from edge-on.
    expect(animate).toHaveBeenCalledTimes(2)
  })

  it('turns back to the front and over again, with the grades on the answer only', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))
    expect(screen.getByRole('button', { name: 'Good, 10m' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show front' }))

    expect(cardText()).toBe('一層')
    expect(screen.queryByRole('group', { name: 'Grade' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show front' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show answer' }))

    expect(cardText()).toContain('aún más')
    expect(screen.getByRole('button', { name: 'Good, 10m' })).toBeInTheDocument()
  })

  it('turns back with the same flip', async () => {
    const user = userEvent.setup()
    const { animate, finish } = stubAnimations()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))
    finish[0]()
    await screen.findByRole('button', { name: 'Show front' })
    // A tap while the answer turns in does nothing.
    await user.click(screen.getByRole('button', { name: 'Show front' }))
    expect(animate).toHaveBeenCalledTimes(2)
    finish[1]()
    await new Promise((resolve) => setTimeout(resolve))

    await user.click(screen.getByRole('button', { name: 'Show front' }))

    expect(animate).toHaveBeenCalledTimes(3)
    expect(cardText()).toContain('aún más')
    finish[2]()
    await waitFor(() => expect(cardText()).toBe('一層'))
    expect(animate).toHaveBeenCalledTimes(4)
  })

  it('stays on the answer while Claude is asked from it', async () => {
    const user = userEvent.setup()
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck({ ...ichisou, leech: null, wordRequest: null })),
      'POST /api/japanese/word-requests': { status: 201, body: { id: 'r9', text: '一層', kind: 'improve', group: null, wordId: 'w1', state: 'pending', attempts: 0, answer: null, summary: null, suggestions: [], question: null, choices: [], decks: ['recognition'] } },
    })
    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    await user.click(screen.getByRole('button', { name: 'Ask Claude to improve' }))

    expect(await screen.findByText('Asked Claude')).toBeInTheDocument()
    expect(cardText()).toContain('aún más')
    expect(screen.getByRole('button', { name: 'Good, 10m' })).toBeInTheDocument()
  })

  it('shows the answer at once under Reduce Motion', async () => {
    const user = userEvent.setup()
    const { animate } = stubAnimations()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)', addEventListener() {}, removeEventListener() {} }))
    renderReview('/japanese/review/recognition', {
      'GET /api/japanese/decks/recognition/next': ok(deck(ichisou)),
    })

    await user.click(await screen.findByRole('button', { name: 'Show answer' }))

    expect(animate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Good, 10m' })).toBeInTheDocument()
  })
})
