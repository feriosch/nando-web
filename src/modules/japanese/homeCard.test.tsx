import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeApi, renderAppWith, type Answers } from '../../test/app'
import { japanese } from '.'

// The Home Card and the settings, as nando-server's internal/japanese/API.md documents them.
type DeckCount = { due: number; newLeft: number; reviewed: number }
type HomeCard = { reviewDay: string; decks: { recognition: DeckCount; production: DeckCount } }
type Settings = { newCards: { recognition: number; production: number }; desiredRetention: number }

const tokyo = { timeZone: 'Asia/Tokyo', heightCm: null }

function renderJapanese(path: string, answers: Answers) {
  const fake = fakeApi({
    'GET /api/settings': { status: 200, body: tokyo },
    'GET /api/japanese/word-requests': { status: 200, body: [] },
    ...answers,
  })
  const router = renderAppWith(path, { api: fake.api, modules: [japanese] })
  return { ...fake, router }
}

function homeCard(recognition: DeckCount, production: DeckCount): HomeCard {
  return { reviewDay: '2026-11-29', decks: { recognition, production } }
}

const defaults: Settings = { newCards: { recognition: 10, production: 10 }, desiredRetention: 0.9 }

describe('Japanese Home Card', () => {
  it('shows each Deck with what is due, new and reviewed, and opens it', async () => {
    const user = userEvent.setup()
    renderJapanese('/', {
      'GET /api/japanese/home-card': {
        status: 200,
        body: homeCard({ due: 12, newLeft: 7, reviewed: 30 }, { due: 0, newLeft: 0, reviewed: 15 }),
      },
      'GET /api/japanese/decks/recognition/next': { status: 200, body: { reviewDay: '2026-11-29', card: null, due: 0, newLeft: 0, reviewed: 0, nextAt: null } },
    })

    const recognition = await screen.findByRole('link', { name: /Recognition/ })
    expect(recognition).toHaveTextContent('Recognition30 reviewed12 due · 7 new')
    const production = screen.getByRole('link', { name: /Production/ })
    expect(production).toHaveTextContent('Production15 reviewedDone')
    expect(production).toHaveAttribute('href', '/japanese/review/production')

    await user.click(recognition)

    expect(await screen.findByRole('heading', { level: 1, name: 'Recognition' })).toBeInTheDocument()
  })

  it('says when it could not load, and loads again', async () => {
    const user = userEvent.setup()
    let fails = true
    renderJapanese('/', {
      'GET /api/japanese/home-card': () =>
        fails
          ? { status: 500 }
          : { status: 200, body: homeCard({ due: 1, newLeft: 0, reviewed: 0 }, { due: 0, newLeft: 10, reviewed: 0 }) },
    })

    expect(await screen.findByText("Couldn't load your Decks.")).toBeInTheDocument()
    fails = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('link', { name: /Recognition/ })).toHaveTextContent('1 due · 0 new')
  })
})

describe('Japanese Settings Section', () => {
  it('shows the review settings and saves them', async () => {
    const user = userEvent.setup()
    const { sent } = renderJapanese('/settings', {
      'GET /api/japanese/settings': { status: 200, body: defaults },
      'PUT /api/japanese/settings': { status: 204 },
    })

    const recognition = await screen.findByLabelText('New Recognition Cards a day')
    expect(recognition).toHaveValue('10')
    expect(screen.getByLabelText('New Production Cards a day')).toHaveValue('10')
    const retention = screen.getByLabelText('Desired retention (%)')
    expect(retention).toHaveValue('90')
    expect(screen.getByText('Higher retention brings Cards back sooner: more Reviews a day.')).toBeInTheDocument()
    // One landmark for the group: the form, named by its heading.
    expect(screen.queryByRole('region', { name: 'Review' })).not.toBeInTheDocument()

    await user.clear(recognition)
    await user.type(recognition, '20')
    await user.clear(screen.getByLabelText('New Production Cards a day'))
    await user.type(screen.getByLabelText('New Production Cards a day'), '5')
    await user.clear(retention)
    await user.type(retention, '85')
    await user.click(within(reviewGroup()).getByRole('button', { name: 'Save' }))

    expect(await within(reviewGroup()).findByRole('status')).toHaveTextContent('Saved.')
    expect(sent.find((s) => s.method === 'PUT')).toEqual({
      method: 'PUT',
      path: '/api/japanese/settings',
      body: { newCards: { recognition: 20, production: 5 }, desiredRetention: 0.85 },
    })
  })

  it('says what is wrong before sending, and shows what the server refuses', async () => {
    const user = userEvent.setup()
    const { sent } = renderJapanese('/settings', {
      'GET /api/japanese/settings': { status: 200, body: defaults },
      'PUT /api/japanese/settings': { status: 400, body: 'desiredRetention must be from 0.70 to 0.97' },
    })
    const recognition = await screen.findByLabelText('New Recognition Cards a day')

    await user.clear(recognition)
    await user.type(recognition, '60')
    await user.click(within(reviewGroup()).getByRole('button', { name: 'Save' }))

    expect(await within(reviewGroup()).findByRole('alert')).toHaveTextContent('Enter the new Cards a day as a whole number from 0 to 50.')
    expect(sent.filter((s) => s.method === 'PUT')).toHaveLength(0)

    await user.clear(recognition)
    await user.type(recognition, '10')
    await user.click(within(reviewGroup()).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(within(reviewGroup()).getByRole('alert')).toHaveTextContent("Couldn't save the review settings: desiredRetention must be from 0.70 to 0.97"),
    )
  })

  it('refuses a retention outside 70% to 97%', async () => {
    const user = userEvent.setup()
    const { sent } = renderJapanese('/settings', {
      'GET /api/japanese/settings': { status: 200, body: defaults },
    })
    const retention = await screen.findByLabelText('Desired retention (%)')

    await user.clear(retention)
    await user.type(retention, '99')
    await user.click(within(reviewGroup()).getByRole('button', { name: 'Save' }))

    expect(await within(reviewGroup()).findByRole('alert')).toHaveTextContent('Enter the desired retention as a whole percentage from 70 to 97.')
    expect(sent.filter((s) => s.method === 'PUT')).toHaveLength(0)
  })
})

// The Review group of the Japanese Settings Section.
function reviewGroup(): HTMLElement {
  return screen.getByRole('form', { name: 'Review' })
}
