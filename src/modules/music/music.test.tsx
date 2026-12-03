import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { apiBaseUrl } from '../../core/config'
import { fakeApi, renderAppWith, type Answers } from '../../test/app'
import { music } from '.'

const tokyo = { timeZone: 'Asia/Tokyo', heightCm: 175 }

// A Song's summary as the lists answer it, made up for tests: no real song, and no lyrics.
function summary(fields: Record<string, unknown> = {}) {
  return {
    id: 's1',
    title: '夜明けの作り話',
    titleReading: 'よあけのつくりばなし',
    artist: '架空バンド',
    language: 'ja',
    kind: 'classic',
    crowd: 'both',
    progress: 'suggested',
    links: { spotifyTrackId: '4uLU6hMCjMI75M1A2tKUQC', youtubeUrl: null, geniusUrl: null },
    karaoke: { dam: true, joysound: null },
    ...fields,
  }
}

const paperMoon = summary({ id: 's2', title: 'Paper Moon Parade', titleReading: null, artist: 'The Made-Up Band', language: 'en', kind: 'trending', crowd: 'international' })

// A whole Song, with its Song Notes, made up for tests.
function song(fields: Record<string, unknown> = {}) {
  return {
    ...summary(),
    links: { spotifyTrackId: '4uLU6hMCjMI75M1A2tKUQC', youtubeUrl: null, geniusUrl: 'https://genius.com/made-up-band-yoake' },
    karaoke: { dam: true, joysound: null },
    notes: {
      gist: 'A made-up anthem everyone sings at the end of the night.',
      chorus: [
        { quote: '作り話の夜明け', meaning: 'the dawn of a story we made up' },
        { quote: 'もう一度だけ', meaning: 'just one more time' },
      ],
      verse: { quote: '駅のベンチで', meaning: 'on the station bench, where it all began' },
      japanese: '作り話 (つくりばなし): a made-up story.',
    },
    progress: 'suggested',
    skip: null,
    source: 'hunt',
    huntId: 'h1',
    addedAt: '2026-12-03T12:00:00Z',
    progressAt: '2026-12-03T12:00:00Z',
    decidedAt: null,
    ...fields,
  }
}

function renderMusic(path: string, answers: Answers) {
  const fake = fakeApi({ 'GET /api/settings': { status: 200, body: tokyo }, ...answers })
  const router = renderAppWith(path, { api: fake.api, modules: [music] })
  return { ...fake, router }
}

describe('Music Home Card', () => {
  it('shows the Suggested, Learning and Karaoke-ready counts and the next Song Hunt, opening the Inbox', async () => {
    renderMusic('/', {
      'GET /api/music/home-card': { status: 200, body: { suggested: 4, learning: 2, karaoke: 18, nextHunt: '2026-12-10T11:00:00Z' } },
    })

    const card = await screen.findByRole('link', { name: /4 Suggested/ })
    expect(card).toHaveAttribute('href', '/music')
    expect(card).toHaveTextContent('2 Learning')
    expect(card).toHaveTextContent('18 Karaoke-ready')
    expect(card).toHaveTextContent('Next Song Hunt Thu 10 Dec, 20:00')
  })

  it('opens the Karaoke List when the Inbox is empty, with no Song Hunt coming', async () => {
    renderMusic('/', {
      'GET /api/music/home-card': { status: 200, body: { suggested: 0, learning: 3, karaoke: 5, nextHunt: null } },
    })

    const card = await screen.findByRole('link', { name: /0 Suggested/ })
    expect(card).toHaveAttribute('href', '/music/karaoke')
    expect(card).not.toHaveTextContent('Next Song Hunt')
  })
})

describe('Inbox', () => {
  it('shows each Suggested Song with its reading, artist, language, Crowd and kind, its title opening its page', async () => {
    renderMusic('/music', { 'GET /api/music/inbox': { status: 200, body: [summary(), paperMoon] } })

    const inbox = await screen.findByRole('list', { name: 'Inbox' })
    const [yoake, moon] = within(inbox).getAllByRole('listitem')
    expect(within(yoake).getByRole('link', { name: /夜明けの作り話/ })).toHaveAttribute('href', '/music/songs/s1')
    expect(yoake).toHaveTextContent('よあけのつくりばなし')
    expect(yoake).toHaveTextContent('架空バンド')
    expect(within(yoake).getByLabelText('Japanese')).toBeInTheDocument()
    expect(within(yoake).getByLabelText('Both crowds')).toBeInTheDocument()
    expect(yoake).toHaveTextContent('Classic')
    expect(within(moon).getByRole('link', { name: /Paper Moon Parade/ })).toHaveAttribute('href', '/music/songs/s2')
    expect(within(moon).getByLabelText('English')).toBeInTheDocument()
    expect(within(moon).getByLabelText('International crowd')).toBeInTheDocument()
    expect(moon).toHaveTextContent('Trending')
    for (const name of ['Keep', 'Already know it', 'Skip']) expect(within(moon).getByRole('button', { name })).toBeInTheDocument()
  })

  it.each([
    ['Keep', { decision: 'keep' }, 'learning'],
    ['Already know it', { decision: 'known' }, 'chorus'],
  ])('%s sends the decision and the card leaves the Inbox at once', async (button, body, progress) => {
    let answer: (value: { status: number; body: unknown }) => void = () => {}
    const { sent } = renderMusic('/music', {
      'GET /api/music/inbox': { status: 200, body: [summary(), paperMoon] },
      'POST /api/music/songs/s2/decision': () => new Promise((resolve) => (answer = resolve)),
    })
    const inbox = await screen.findByRole('list', { name: 'Inbox' })

    await userEvent.click(within(within(inbox).getAllByRole('listitem')[1]).getByRole('button', { name: button }))

    expect(within(inbox).queryByText('Paper Moon Parade')).not.toBeInTheDocument()
    expect(sent).toContainEqual({ method: 'POST', path: '/api/music/songs/s2/decision', body })
    answer({ status: 200, body: { ...paperMoon, progress } })
    expect(within(inbox).getByText('夜明けの作り話')).toBeInTheDocument()
  })

  it('puts a card back, saying why, when its decision fails', async () => {
    renderMusic('/music', {
      'GET /api/music/inbox': { status: 200, body: [summary(), paperMoon] },
      'POST /api/music/songs/s1/decision': { status: 500, body: 'database down' },
    })
    const inbox = await screen.findByRole('list', { name: 'Inbox' })

    await userEvent.click(within(within(inbox).getAllByRole('listitem')[0]).getByRole('button', { name: 'Keep' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save “夜明けの作り話”: database down")
    const cards = within(inbox).getAllByRole('listitem')
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveTextContent('夜明けの作り話')
  })

  it('puts a failed card back in its place after another card left meanwhile', async () => {
    const third = summary({ id: 's3', title: 'Bailando en la Luna Falsa', titleReading: null, artist: 'Los Inventados', language: 'es' })
    let answerMoon: (value: { status: number; body: unknown }) => void = () => {}
    renderMusic('/music', {
      'GET /api/music/inbox': { status: 200, body: [summary(), paperMoon, third] },
      'POST /api/music/songs/s2/decision': () => new Promise((resolve) => (answerMoon = resolve)),
      'POST /api/music/songs/s1/decision': () => new Promise(() => {}),
    })
    const inbox = await screen.findByRole('list', { name: 'Inbox' })

    await userEvent.click(within(within(inbox).getAllByRole('listitem')[1]).getByRole('button', { name: 'Keep' }))
    await userEvent.click(within(within(inbox).getAllByRole('listitem')[0]).getByRole('button', { name: 'Keep' }))
    answerMoon({ status: 500, body: 'database down' })

    expect(await screen.findByRole('alert')).toHaveTextContent('Paper Moon Parade')
    expect(within(inbox).getAllByRole('listitem').map((card) => within(card).getAllByRole('link')[0].textContent)).toEqual([
      'Paper Moon Parade',
      'Bailando en la Luna Falsa',
    ])
  })

  it('says so and loads the Inbox again when a Song changed meanwhile', async () => {
    let inboxNow = [summary(), paperMoon]
    renderMusic('/music', {
      'GET /api/music/inbox': () => ({ status: 200, body: inboxNow }),
      'POST /api/music/songs/s1/decision': () => {
        // The Music Assistant decided it meanwhile.
        inboxNow = [paperMoon]
        return { status: 409, body: 'the song moved meanwhile' }
      },
    })
    const inbox = await screen.findByRole('list', { name: 'Inbox' })

    await userEvent.click(within(within(inbox).getAllByRole('listitem')[0]).getByRole('button', { name: 'Already know it' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('“夜明けの作り話” changed meanwhile')
    await waitFor(() => expect(within(inbox).getAllByRole('listitem')).toHaveLength(1))
    expect(within(inbox).getByText('Paper Moon Parade')).toBeInTheDocument()
  })
})

describe('Skip sheet', () => {
  it.each([
    ['Not my vibe', 'not_my_vibe'],
    ['Too hard to sing', 'too_hard'],
    ['Nobody sings this', 'nobody_sings'],
    ['Other', 'other'],
  ])('sends a Skip with the reason tapped: %s', async (chip, skipReason) => {
    let inboxNow = [summary(), paperMoon]
    const { sent } = renderMusic('/music', {
      'GET /api/music/inbox': () => ({ status: 200, body: inboxNow }),
      'POST /api/music/songs/s2/decision': () => {
        inboxNow = [summary()]
        return { status: 200, body: { ...paperMoon, progress: 'skipped', skip: { reason: skipReason, note: '', askedAt: null } } }
      },
    })
    const inbox = await screen.findByRole('list', { name: 'Inbox' })

    await userEvent.click(within(within(inbox).getAllByRole('listitem')[1]).getByRole('button', { name: 'Skip' }))
    const sheet = await screen.findByRole('dialog', { name: 'Why skip it?' })
    expect(sent.filter((r) => r.method === 'POST')).toEqual([])
    await userEvent.click(within(sheet).getByRole('button', { name: chip }))

    expect(sent).toContainEqual({ method: 'POST', path: '/api/music/songs/s2/decision', body: { decision: 'skip', skipReason } })
    expect(within(inbox).queryByText('Paper Moon Parade')).not.toBeInTheDocument()
  })

  it('skips nothing when dismissed', async () => {
    const { sent } = renderMusic('/music', { 'GET /api/music/inbox': { status: 200, body: [summary()] } })
    const inbox = await screen.findByRole('list', { name: 'Inbox' })

    await userEvent.click(within(inbox).getByRole('button', { name: 'Skip' }))
    await screen.findByRole('dialog', { name: 'Why skip it?' })
    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(sent.filter((r) => r.method === 'POST')).toEqual([])
    expect(within(inbox).getByText('夜明けの作り話')).toBeInTheDocument()
  })
})

describe('Empty Inbox', () => {
  it('says when the next Song Hunt is', async () => {
    renderMusic('/music', {
      'GET /api/music/inbox': { status: 200, body: [] },
      'GET /api/music/home-card': { status: 200, body: { suggested: 0, learning: 2, karaoke: 18, nextHunt: '2026-12-10T11:00:00Z' } },
    })

    expect(await screen.findByText(/Nothing to decide/)).toHaveTextContent('The next Song Hunt is Thu 10 Dec, 20:00.')
  })

  it('says Song Hunts are off when they are', async () => {
    renderMusic('/music', {
      'GET /api/music/inbox': { status: 200, body: [] },
      'GET /api/music/home-card': { status: 200, body: { suggested: 0, learning: 2, karaoke: 18, nextHunt: null } },
      'GET /api/music/settings': { status: 200, body: { songHunt: { enabled: false, cadence: 'weekly', weekday: 'thursday', time: '20:00' } } },
    })

    expect(await screen.findByText(/Song Hunts are off/)).toHaveTextContent('Nothing to decide.')
  })

  it('says the next Song Hunt waits while Learning holds it back', async () => {
    renderMusic('/music', {
      'GET /api/music/inbox': { status: 200, body: [] },
      'GET /api/music/home-card': { status: 200, body: { suggested: 0, learning: 30, karaoke: 18, nextHunt: null } },
      'GET /api/music/settings': { status: 200, body: { songHunt: { enabled: true, cadence: 'weekly', weekday: 'thursday', time: '20:00' } } },
    })

    expect(await screen.findByText(/Nothing to decide/)).toHaveTextContent('waits until you have learnt more')
  })
})

describe('Music screen', () => {
  it('opens Learning and the Karaoke List', async () => {
    renderMusic('/music', {
      'GET /api/music/inbox': { status: 200, body: [] },
      'GET /api/music/home-card': { status: 200, body: { suggested: 0, learning: 2, karaoke: 18, nextHunt: null } },
    })

    expect(await screen.findByRole('link', { name: /Learning/ })).toHaveAttribute('href', '/music/learning')
    expect(screen.getByRole('link', { name: /Karaoke List/ })).toHaveAttribute('href', '/music/karaoke')
  })
})

describe('Song page', () => {
  it('shows the Song, its Karaoke Availability and its Song Notes', async () => {
    renderMusic('/music/songs/s1', { 'GET /api/music/songs/s1': { status: 200, body: song() } })

    expect(await screen.findByRole('heading', { level: 1, name: '夜明けの作り話' })).toBeInTheDocument()
    expect(screen.getByText('よあけのつくりばなし')).toBeInTheDocument()
    expect(screen.getByText('架空バンド')).toBeInTheDocument()
    expect(screen.getByLabelText('Japanese')).toBeInTheDocument()
    expect(screen.getByLabelText('Both crowds')).toBeInTheDocument()
    expect(screen.getByText('Classic')).toBeInTheDocument()
    expect(screen.getByText('On DAM')).toBeInTheDocument()
    expect(screen.queryByText(/JOYSOUND/)).not.toBeInTheDocument()
    expect(screen.getByText('A made-up anthem everyone sings at the end of the night.')).toBeInTheDocument()
    const chorus = screen.getByRole('list', { name: 'Chorus' })
    const [first, second] = within(chorus).getAllByRole('listitem')
    expect(first).toHaveTextContent('「作り話の夜明け」')
    expect(first).toHaveTextContent('the dawn of a story we made up')
    expect(second).toHaveTextContent('「もう一度だけ」')
    expect(screen.getByRole('region', { name: 'Verse highlight' })).toHaveTextContent('on the station bench, where it all began')
    expect(screen.getByRole('region', { name: 'Japanese notes' })).toHaveTextContent('作り話 (つくりばなし): a made-up story.')
  })

  it('shows only the links the Song has, each opening outside Nando', async () => {
    renderMusic('/music/songs/s1', { 'GET /api/music/songs/s1': { status: 200, body: song() } })

    const spotify = await screen.findByRole('link', { name: 'Open in Spotify' })
    expect(spotify).toHaveAttribute('href', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC')
    expect(spotify).toHaveAttribute('target', '_blank')
    expect(spotify).toHaveAttribute('rel', 'noopener noreferrer')
    const genius = screen.getByRole('link', { name: 'Open in Genius' })
    expect(genius).toHaveAttribute('href', 'https://genius.com/made-up-band-yoake')
    expect(genius).toHaveAttribute('target', '_blank')
    expect(screen.queryByRole('link', { name: 'Open in YouTube' })).not.toBeInTheDocument()
    expect(screen.queryByText(/https:/)).not.toBeInTheDocument()
  })

  it('leaves out the Song Notes a Song has none of, and Karaoke Availability while unchecked', async () => {
    renderMusic('/music/songs/s2', {
      'GET /api/music/songs/s2': {
        status: 200,
        body: song({ ...paperMoon, karaoke: { dam: null, joysound: false }, notes: { gist: 'Made up.', chorus: [{ quote: 'paper moon', meaning: 'a fake moon' }], verse: null, japanese: null } }),
      },
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'Paper Moon Parade' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Chorus' })).toHaveTextContent('“paper moon”')
    expect(screen.getByText('Not on JOYSOUND')).toBeInTheDocument()
    expect(screen.queryByText(/DAM/)).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Verse highlight' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Japanese notes' })).not.toBeInTheDocument()
  })

  it('decides a Suggested Song, then shows its Progress', async () => {
    let now = song()
    const { sent } = renderMusic('/music/songs/s1', {
      'GET /api/music/songs/s1': () => ({ status: 200, body: now }),
      'POST /api/music/songs/s1/decision': () => {
        now = song({ progress: 'learning', decidedAt: '2026-12-03T13:00:00Z' })
        return { status: 200, body: now }
      },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Keep' }))

    expect(sent).toContainEqual({ method: 'POST', path: '/api/music/songs/s1/decision', body: { decision: 'keep' } })
    const progress = await screen.findByRole('radiogroup', { name: 'Progress' })
    expect(within(progress).getByRole('radio', { name: 'Learning' })).toBeChecked()
    expect(screen.queryByRole('button', { name: 'Keep' })).not.toBeInTheDocument()
  })

  it('skips a Suggested Song with the reason tapped', async () => {
    let now = song()
    const { sent } = renderMusic('/music/songs/s1', {
      'GET /api/music/songs/s1': () => ({ status: 200, body: now }),
      'POST /api/music/songs/s1/decision': () => {
        now = song({ progress: 'skipped', skip: { reason: 'nobody_sings', note: '', askedAt: null } })
        return { status: 200, body: now }
      },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Skip' }))
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Why skip it?' })).getByRole('button', { name: 'Nobody sings this' }))

    expect(sent).toContainEqual({ method: 'POST', path: '/api/music/songs/s1/decision', body: { decision: 'skip', skipReason: 'nobody_sings' } })
    expect(await screen.findByText('Skipped · Nobody sings this')).toBeInTheDocument()
  })

  it('moves a kept Song\'s Progress up and back down', async () => {
    let progress = 'learning'
    const { sent } = renderMusic('/music/songs/s1', {
      'GET /api/music/songs/s1': () => ({ status: 200, body: song({ progress }) }),
      'POST /api/music/songs/s1/progress': (body) => {
        progress = (body as { progress: string }).progress
        return { status: 200, body: song({ progress }) }
      },
    })
    const control = await screen.findByRole('radiogroup', { name: 'Progress' })
    expect(within(control).getByRole('radio', { name: 'Learning' })).toBeChecked()

    await userEvent.click(within(control).getByRole('radio', { name: 'Full ⭐' }))
    await waitFor(() => expect(within(control).getByRole('radio', { name: 'Full ⭐' })).toBeChecked())
    await userEvent.click(within(control).getByRole('radio', { name: 'Chorus ✅' }))
    await waitFor(() => expect(within(control).getByRole('radio', { name: 'Chorus ✅' })).toBeChecked())

    expect(sent.filter((r) => r.method === 'POST')).toEqual([
      { method: 'POST', path: '/api/music/songs/s1/progress', body: { progress: 'full' } },
      { method: 'POST', path: '/api/music/songs/s1/progress', body: { progress: 'chorus' } },
    ])
    expect(screen.queryByRole('button', { name: 'Keep' })).not.toBeInTheDocument()
  })

  it('keeps the last Progress tapped while the moves before it answer', async () => {
    const answers: ((value: { status: number; body: unknown }) => void)[] = []
    renderMusic('/music/songs/s1', {
      'GET /api/music/songs/s1': { status: 200, body: song({ progress: 'learning' }) },
      'POST /api/music/songs/s1/progress': () => new Promise((resolve) => answers.push(resolve)),
    })
    const control = await screen.findByRole('radiogroup', { name: 'Progress' })

    await userEvent.click(within(control).getByRole('radio', { name: 'Chorus ✅' }))
    await userEvent.click(within(control).getByRole('radio', { name: 'Full ⭐' }))
    expect(within(control).getByRole('radio', { name: 'Full ⭐' })).toBeChecked()
    answers[0]({ status: 200, body: song({ progress: 'chorus' }) })

    await waitFor(() => expect(answers).toHaveLength(2))
    expect(within(control).getByRole('radio', { name: 'Full ⭐' })).toBeChecked()
    answers[1]({ status: 200, body: song({ progress: 'full' }) })
  })

  it('puts the Progress back, saying why, and loads the Song again when it changed meanwhile', async () => {
    let progress = 'chorus'
    renderMusic('/music/songs/s1', {
      'GET /api/music/songs/s1': () => ({ status: 200, body: song({ progress }) }),
      'POST /api/music/songs/s1/progress': () => {
        // The Music Assistant moved it meanwhile.
        progress = 'full'
        return { status: 409, body: 'the song moved meanwhile' }
      },
    })
    const control = await screen.findByRole('radiogroup', { name: 'Progress' })

    await userEvent.click(within(control).getByRole('radio', { name: 'Learning' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('“夜明けの作り話” changed meanwhile')
    await waitFor(() => expect(within(control).getByRole('radio', { name: 'Full ⭐' })).toBeChecked())
  })

  it('shows a Skipped Song\'s reason, and no buttons', async () => {
    renderMusic('/music/songs/s1', {
      'GET /api/music/songs/s1': { status: 200, body: song({ progress: 'skipped', skip: { reason: 'too_hard', note: '', askedAt: null } }) },
    })

    expect(await screen.findByText('Skipped · Too hard to sing')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Keep' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
  })

  it('says a Song is gone from Nando', async () => {
    renderMusic('/music/songs/s9', { 'GET /api/music/songs/s9': { status: 404, body: 'no such song' } })

    expect(await screen.findByText('This Song is gone from Nando.')).toBeInTheDocument()
  })
})

describe('Learning', () => {
  const yoakeLearning = summary({ progress: 'learning' })
  const moonLearning = { ...paperMoon, progress: 'learning' }

  it('shows each Song at Learning with its artist and badges, a tap on it opening its page', async () => {
    renderMusic('/music/learning', { 'GET /api/music/learning': { status: 200, body: [yoakeLearning, moonLearning] } })

    const list = await screen.findByRole('list', { name: 'Learning' })
    const [yoake, moon] = within(list).getAllByRole('listitem')
    expect(within(yoake).getByRole('link', { name: /夜明けの作り話/ })).toHaveAttribute('href', '/music/songs/s1')
    expect(yoake).toHaveTextContent('架空バンド')
    expect(within(yoake).getByLabelText('Both crowds')).toBeInTheDocument()
    expect(within(moon).getByRole('link', { name: /Paper Moon Parade/ })).toHaveAttribute('href', '/music/songs/s2')
    expect(within(moon).getByLabelText('English')).toBeInTheDocument()
    expect(moon).toHaveTextContent('Trending')
  })

  it('moves a Song to Chorus with one tap, and the Song leaves Learning at once', async () => {
    let answer: (value: { status: number; body: unknown }) => void = () => {}
    const { sent } = renderMusic('/music/learning', {
      'GET /api/music/learning': { status: 200, body: [yoakeLearning, moonLearning] },
      'POST /api/music/songs/s2/progress': () => new Promise((resolve) => (answer = resolve)),
    })
    const list = await screen.findByRole('list', { name: 'Learning' })

    await userEvent.click(within(list).getByRole('button', { name: 'Move Paper Moon Parade to Chorus' }))

    expect(within(list).queryByText('Paper Moon Parade')).not.toBeInTheDocument()
    expect(sent).toContainEqual({ method: 'POST', path: '/api/music/songs/s2/progress', body: { progress: 'chorus' } })
    answer({ status: 200, body: song({ ...moonLearning, progress: 'chorus' }) })
    expect(within(list).getByText('夜明けの作り話')).toBeInTheDocument()
  })

  it('puts a Song back, saying why, when moving it fails', async () => {
    renderMusic('/music/learning', {
      'GET /api/music/learning': { status: 200, body: [yoakeLearning, moonLearning] },
      'POST /api/music/songs/s1/progress': { status: 500, body: 'database down' },
    })
    const list = await screen.findByRole('list', { name: 'Learning' })

    await userEvent.click(within(list).getByRole('button', { name: 'Move 夜明けの作り話 to Chorus' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save “夜明けの作り話”: database down")
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('夜明けの作り話')
  })

  it('says to Keep Songs from the Inbox when nothing is at Learning', async () => {
    renderMusic('/music/learning', { 'GET /api/music/learning': { status: 200, body: [] } })

    expect(await screen.findByText(/Keep Songs from the Inbox/)).toBeInTheDocument()
  })
})

describe('Karaoke List', () => {
  const yoakeFull = summary({ progress: 'full' })
  const moonChorus = { ...paperMoon, progress: 'chorus' }
  const luna = summary({ id: 's3', title: 'Bailando en la Luna Falsa', titleReading: null, artist: 'Los Inventados', language: 'es', crowd: 'international', progress: 'chorus' })
  const karaoke = (lists: Record<string, unknown[]> = {}) => ({ status: 200, body: { en: [moonChorus], ja: [yoakeFull], es: [luna], ...lists } })

  it('groups the Songs under their languages, with Full ⭐ marked, each opening its page', async () => {
    renderMusic('/music/karaoke', { 'GET /api/music/karaoke': karaoke() })

    const english = await screen.findByRole('list', { name: 'English' })
    const japanese = screen.getByRole('list', { name: 'Japanese' })
    const spanish = screen.getByRole('list', { name: 'Spanish' })
    expect(within(english).getByRole('link', { name: /Paper Moon Parade/ })).toHaveAttribute('href', '/music/songs/s2')
    expect(within(english).queryByLabelText('Full')).not.toBeInTheDocument()
    const yoake = within(japanese).getByRole('link', { name: /夜明けの作り話/ })
    expect(yoake).toHaveAttribute('href', '/music/songs/s1')
    expect(within(yoake).getByLabelText('Full')).toHaveTextContent('⭐')
    expect(within(spanish).getByRole('link', { name: /Bailando en la Luna Falsa/ })).toHaveTextContent('Los Inventados')
    expect(screen.queryByRole('button', { name: /Chorus|Full|Keep/ })).not.toBeInTheDocument()
  })

  it('leaves out a language with no Songs, and says so when there are none at all', async () => {
    renderMusic('/music/karaoke', { 'GET /api/music/karaoke': karaoke({ es: [] }) })

    expect(await screen.findByRole('list', { name: 'English' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Spanish' })).not.toBeInTheDocument()
  })

  it('sends the Crowd filter, showing 🤝 on the Songs for Both Crowds', async () => {
    const { sent } = renderMusic('/music/karaoke', {
      'GET /api/music/karaoke': (_body, query) =>
        query.get('crowd') === 'japanese' ? karaoke({ en: [], es: [] }) : karaoke(),
    })
    const filter = await screen.findByRole('radiogroup', { name: 'Crowd' })
    expect(within(filter).getByRole('radio', { name: 'All' })).toBeChecked()
    expect(await screen.findByRole('list', { name: 'English' })).toBeInTheDocument()

    await userEvent.click(within(filter).getByRole('radio', { name: '🇯🇵 Japanese crowd' }))

    await waitFor(() => expect(screen.queryByRole('list', { name: 'English' })).not.toBeInTheDocument())
    expect(sent.filter((r) => r.path === '/api/music/karaoke')).toHaveLength(2)
    expect(within(screen.getByRole('list', { name: 'Japanese' })).getByLabelText('Both crowds')).toHaveTextContent('🤝')
  })

  it('sends the International crowd, and remembers the filter on this device', async () => {
    const queries: (string | null)[] = []
    const answers = {
      'GET /api/music/karaoke': (_body: unknown, query: URLSearchParams) => {
        queries.push(query.get('crowd'))
        return karaoke()
      },
    }
    renderMusic('/music/karaoke', answers)
    await userEvent.click(await screen.findByRole('radio', { name: '🌍 International crowd' }))
    await waitFor(() => expect(queries).toEqual([null, 'international']))
    cleanup()

    renderMusic('/music/karaoke', answers)

    expect(await screen.findByRole('radio', { name: '🌍 International crowd' })).toBeChecked()
    await waitFor(() => expect(queries).toEqual([null, 'international', 'international']))
  })

  it('says when a Crowd has no Songs to sing yet', async () => {
    localStorage.setItem('nando.music.karaokeCrowd', 'japanese')
    renderMusic('/music/karaoke', { 'GET /api/music/karaoke': karaoke({ en: [], ja: [], es: [] }) })

    expect(await screen.findByText('No Songs to sing with a Japanese crowd yet.')).toBeInTheDocument()
  })

  it('says when there are no Songs to sing yet', async () => {
    renderMusic('/music/karaoke', { 'GET /api/music/karaoke': karaoke({ en: [], ja: [], es: [] }) })

    expect(await screen.findByText(/No Songs to sing yet/)).toBeInTheDocument()
  })
})

describe('Music Settings Section', () => {
  const musicSettings = (spotify: Record<string, unknown> = {}) => ({
    learningLimit: 15,
    mixTargets: { languages: { en: 40, ja: 40, es: 20 }, classicShare: 70 },
    tasteProfile: { text: 'Likes big made-up choruses; skips slow ballads.', updatedAt: '2026-12-02T12:00:00Z' },
    songHunt: { enabled: true, cadence: 'weekly', weekday: 'thursday', time: '20:00' },
    spotify: { connected: false, connectedAt: null, lastSync: null, ...spotify },
  })
  const connected = { connected: true, connectedAt: '2026-12-01T12:00:00Z', lastSync: { at: '2026-12-03T12:00:05Z', ok: true, error: '' } }

  function renderSettings(path: string, answers: Answers) {
    const left: string[] = []
    const fake = fakeApi({ 'GET /api/settings': { status: 200, body: tokyo }, ...answers })
    const router = renderAppWith(path, { api: fake.api, modules: [music], leave: (url) => left.push(url) })
    const section = async () => screen.findByRole('region', { name: 'Music' })
    return { ...fake, router, left, section }
  }

  it('shows the Song Hunts, the Learning Limit, the Mix Targets and the Taste Profile, read-only', async () => {
    const { section } = renderSettings('/settings', { 'GET /api/music/settings': { status: 200, body: musicSettings() } })

    const music = await section()
    expect(await within(music).findByText('Weekly, Thursday at 20:00')).toBeInTheDocument()
    expect(music).toHaveTextContent('Learning Limit15')
    expect(music).toHaveTextContent('40% English · 40% Japanese · 20% Spanish')
    expect(music).toHaveTextContent('70% Classic · 30% Trending')
    expect(music).toHaveTextContent('Likes big made-up choruses; skips slow ballads.')
    expect(music).toHaveTextContent('Updated 2 Dec 2026')
    expect(music).toHaveTextContent('To change these, tell the Music Assistant.')
    expect(within(music).queryByRole('switch')).not.toBeInTheDocument()
  })

  it('says when Song Hunts are off', async () => {
    const settings = { ...musicSettings(), songHunt: { enabled: false, cadence: 'fortnightly', weekday: 'monday', time: '09:30' } }
    const { section } = renderSettings('/settings', { 'GET /api/music/settings': { status: 200, body: settings } })

    expect(await within(await section()).findByText('Off')).toBeInTheDocument()
  })

  it('offers to connect Spotify, leaving Nando for the connect page', async () => {
    const { section, left } = renderSettings('/settings', { 'GET /api/music/settings': { status: 200, body: musicSettings() } })
    const music = await section()

    await userEvent.click(await within(music).findByRole('button', { name: 'Connect Spotify' }))

    expect(left).toEqual([`${apiBaseUrl}/api/music/spotify/connect`])
    expect(within(music).queryByRole('button', { name: 'Disconnect' })).not.toBeInTheDocument()
  })

  it('shows since when Spotify is connected and the last Playlist Sync', async () => {
    const { section } = renderSettings('/settings', { 'GET /api/music/settings': { status: 200, body: musicSettings(connected) } })
    const music = await section()

    expect(await within(music).findByText('Connected since 1 Dec 2026')).toBeInTheDocument()
    expect(music).toHaveTextContent('Last Playlist SyncThu 3 Dec, 21:00')
    expect(within(music).queryByRole('button', { name: 'Connect Spotify' })).not.toBeInTheDocument()
  })

  it('says why the last Playlist Sync failed', async () => {
    const failed = { ...connected, lastSync: { at: '2026-12-03T12:00:05Z', ok: false, error: "Spotify refused: is the Owner's Premium active?" } }
    const { section } = renderSettings('/settings', { 'GET /api/music/settings': { status: 200, body: musicSettings(failed) } })

    expect(await within(await section()).findByText(/Failed Thu 3 Dec, 21:00: Spotify refused: is the Owner's Premium active\?/)).toBeInTheDocument()
  })

  it('says why the last Playlist Sync failed after Spotify disconnected Nando', async () => {
    const cutOff = { lastSync: { at: '2026-12-03T12:00:05Z', ok: false, error: 'Spotify took back access: connect Spotify again.' } }
    const { section } = renderSettings('/settings', { 'GET /api/music/settings': { status: 200, body: musicSettings(cutOff) } })
    const music = await section()

    expect(await within(music).findByText(/Failed Thu 3 Dec, 21:00: Spotify took back access/)).toBeInTheDocument()
    expect(within(music).getByRole('button', { name: 'Connect Spotify' })).toBeInTheDocument()
  })

  it('says it couldn\'t load the Music settings when the Owner Time Zone fails to load', async () => {
    const { section } = renderSettings('/settings', {
      'GET /api/settings': { status: 500, body: 'database down' },
      'GET /api/music/settings': { status: 200, body: musicSettings() },
    })

    expect(await within(await section()).findByText("Couldn't load the Music settings.")).toBeInTheDocument()
  })

  it('disconnects Spotify after asking, then offers to connect again', async () => {
    let isConnected = true
    const { section, sent } = renderSettings('/settings', {
      'GET /api/music/settings': () => ({ status: 200, body: musicSettings(isConnected ? connected : { lastSync: connected.lastSync }) }),
      'POST /api/music/spotify/disconnect': () => {
        isConnected = false
        return { status: 204 }
      },
    })
    const music = await section()

    await userEvent.click(await within(music).findByRole('button', { name: 'Disconnect' }))
    const ask = await screen.findByRole('alertdialog', { name: 'Disconnect Spotify?' })
    expect(ask).toHaveTextContent('playlists stay in Spotify')
    await userEvent.click(within(ask).getByRole('button', { name: 'Cancel' }))
    expect(sent.filter((r) => r.method === 'POST')).toEqual([])

    await userEvent.click(within(music).getByRole('button', { name: 'Disconnect' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Disconnect' }))

    expect(sent).toContainEqual({ method: 'POST', path: '/api/music/spotify/disconnect', body: undefined })
    expect(await within(music).findByRole('button', { name: 'Connect Spotify' })).toBeInTheDocument()
  })

  it('says Spotify is connected on coming back, only once', async () => {
    const { section, router } = renderSettings('/settings?spotify=connected', {
      'GET /api/music/settings': { status: 200, body: musicSettings(connected) },
    })

    expect(await within(await section()).findByText('Spotify is connected.')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toBe(''))

    await act(() => router.navigate('/music/karaoke'))
    await act(() => router.navigate('/settings'))
    await within(await section()).findByText('Connected since 1 Dec 2026')
    expect(screen.queryByText('Spotify is connected.')).not.toBeInTheDocument()
  })

  it('stops saying Spotify is connected once it is disconnected', async () => {
    let isConnected = true
    const { section } = renderSettings('/settings?spotify=connected', {
      'GET /api/music/settings': () => ({ status: 200, body: musicSettings(isConnected ? connected : {}) }),
      'POST /api/music/spotify/disconnect': () => {
        isConnected = false
        return { status: 204 }
      },
    })
    const music = await section()
    expect(await within(music).findByText('Spotify is connected.')).toBeInTheDocument()

    await userEvent.click(within(music).getByRole('button', { name: 'Disconnect' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Disconnect' }))

    expect(await within(music).findByRole('button', { name: 'Connect Spotify' })).toBeInTheDocument()
    expect(within(music).queryByText('Spotify is connected.')).not.toBeInTheDocument()
  })

  it('says calmly when connecting failed, which it does while Spotify isn’t set up on the server', async () => {
    const { section } = renderSettings('/settings?spotify=failed', {
      'GET /api/music/settings': { status: 200, body: musicSettings() },
    })

    const music = await section()
    expect(await within(music).findByText(/Spotify didn't connect/)).toHaveTextContent("Spotify isn't set up on the server yet")
    expect(within(music).getByRole('button', { name: 'Connect Spotify' })).toBeInTheDocument()
  })
})
