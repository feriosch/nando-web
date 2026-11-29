import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeApi, renderAppWith, type Answers } from '../../test/app'
import { travel } from '.'
import { farePrice, fareDates, stayLine } from './travel'

const tokyo = { timeZone: 'Asia/Tokyo', heightCm: 175 }

type Leg = { flights: { carrier: string; number: string; from: string; to: string; departs: string; arrives: string }[]; stops: number; durationMinutes: number }

// A Fare as nando-server answers it, made up for tests.
function fare(fields: Record<string, unknown> = {}) {
  const leg = (from: string, to: string, day: string): Leg => ({
    flights: [{ carrier: 'XX', number: 'XX1', from, to, departs: `${day}T10:00`, arrives: `${day}T22:00` }],
    stops: 0,
    durationMinutes: 480,
  })
  return {
    id: 'f1', tripId: 't1', party: 'owner', checkId: 'c1', foundAt: '2026-11-22T12:00:00Z', source: 'kiwi',
    departDate: '2027-05-12', returnDate: '2027-05-19', nights: 7,
    outbound: leg('AAA', 'BBB', '2027-05-12'), inbound: leg('BBB', 'AAA', '2027-05-19'),
    separateTickets: false, cabin: 'economy', bagsIncluded: true, currency: 'JPY',
    total: 112000, perPerson: 112000, bookingUrl: 'https://fares.example.com/1', leaveNeeded: null,
    ...fields,
  }
}

const trip = {
  id: 't1', name: 'Beach week', origins: ['AAA'], destinations: ['BBB'], nights: { min: 6, max: 9 },
  windows: [{ from: '2027-05-10', to: '2027-06-30', note: '' }], avoid: [], cabin: 'economy', checkedBags: 1,
  maxStops: 1, separateTickets: true, parties: [{ key: 'owner', adults: 1 }, { key: 'with_companion', adults: 2 }],
  status: 'watching', statusChangedOn: '2026-11-22', notes: '', targetFares: [],
}

function renderTravel(path: string, answers: Answers) {
  const fake = fakeApi({ 'GET /api/settings': { status: 200, body: tokyo }, ...answers })
  renderAppWith(path, { api: fake.api, modules: [travel] })
  return fake
}

describe('Travel Home Cards', () => {
  it('shows each Watching Trip with its best Fare per person and trend, opening its page', async () => {
    renderTravel('/', {
      'GET /api/travel/cards': {
        status: 200,
        body: {
          cards: [
            { tripId: 't1', name: 'Beach week', party: 'with_companion', perPerson: 110231, trend: 'down' },
            { tripId: 't2', name: 'City break', party: null, perPerson: null, trend: null },
          ],
        },
      },
    })

    const beach = await screen.findByRole('link', { name: /Beach week/ })
    expect(beach).toHaveAttribute('href', '/travel/trips/t1')
    expect(beach).toHaveTextContent('¥110,231')
    expect(beach).toHaveTextContent('Together')
    expect(beach).toHaveTextContent('Down since last week')
    const city = screen.getByRole('link', { name: /City break/ })
    expect(city).toHaveTextContent('No fares yet')
  })

  it('opens the Travel screen when no Trip is watched', async () => {
    renderTravel('/', { 'GET /api/travel/cards': { status: 200, body: { cards: [] } } })

    const card = await screen.findByRole('link', { name: /No Trips watched/ })
    expect(card).toHaveAttribute('href', '/travel')
  })
})

describe('Travel screen', () => {
  it('lists Watching Trips first with each Party\'s best Fare, then the others', async () => {
    renderTravel('/travel', {
      'GET /api/travel/trips': {
        status: 200,
        body: {
          trips: [
            {
              id: 't1', name: 'Beach week', origins: ['AAA'], destinations: ['BBB'], status: 'watching',
              parties: [{ key: 'owner', adults: 1, best: fare(), sinceLastWeek: -10000, targetFare: 110000, verdictLevel: 'low' }],
            },
            { id: 't2', name: 'Alps', origins: ['AAA'], destinations: ['CCC'], status: 'booked', parties: [{ key: 'owner', adults: 1, best: null, sinceLastWeek: null, targetFare: null, verdictLevel: null }] },
          ],
        },
      },
    })

    const watching = await screen.findByRole('list', { name: 'Watching' })
    const beach = within(watching).getByRole('link', { name: /Beach week/ })
    expect(beach).toHaveAttribute('href', '/travel/trips/t1')
    expect(beach).toHaveTextContent('AAA → BBB')
    expect(beach).toHaveTextContent('Just you · ¥112,000')
    expect(beach).toHaveTextContent('−¥10,000')
    const closed = screen.getByRole('list', { name: 'Booked and dropped' })
    expect(within(closed).getByRole('link', { name: /Alps/ })).toHaveTextContent('Booked')
  })
})

describe('Trip page', () => {
  it('shows each Party\'s history, cheapest weeks and top Fares, with Separate Tickets beside the best on one ticket', async () => {
    renderTravel('/travel/trips/t1', {
      'GET /api/travel/trips/t1': {
        status: 200,
        body: {
          trip,
          parties: [
            {
              key: 'owner', adults: 1,
              history: [{ day: '2026-11-22', perPerson: 120000 }, { day: '2026-11-23', perPerson: 110000 }],
              byWeek: [{ week: '2027-05-10', fare: fare({ id: 'f2', perPerson: 125000, total: 125000 }) }, { week: '2027-05-17', fare: fare({ id: 'f3', perPerson: 110000, total: 110000 }) }],
              top: [fare({ id: 'f3', perPerson: 110000, total: 110000, separateTickets: true, bookingUrl: 'https://fares.example.com/3' }), fare({ id: 'f2', perPerson: 125000, total: 125000 })],
              bestSingleTicket: fare({ id: 'f2', perPerson: 125000, total: 125000 }),
              verdicts: [{ tripId: 't1', party: 'owner', departDate: '2027-05-12', returnDate: '2027-05-19', level: 'low', lowestPrice: 110000, typicalRange: [120000, 150000], history: [], cheapestPrice: 110000, cheapestAirlines: ['Air X'], fetchedAt: '2026-11-23T03:00:00Z' }],
              targetFare: 105000,
            },
            {
              key: 'with_companion', adults: 2, history: [], byWeek: [],
              top: [fare({ id: 'f4', party: 'with_companion', perPerson: 110231, total: 220461, leaveNeeded: { days: 5, withRemoteDays: 3 } })],
              bestSingleTicket: null, verdicts: [], targetFare: null,
            },
          ],
        },
      },
    })

    expect(await screen.findByRole('heading', { name: 'Beach week', level: 1 })).toBeInTheDocument()
    const owner = screen.getByRole('region', { name: 'Just you' })
    expect(within(owner).getByRole('img', { name: /Best per person.*¥120,000.*¥110,000/ })).toBeInTheDocument()
    expect(within(owner).getByRole('listitem', { name: /Week of 10 May.*¥125,000/ })).toBeInTheDocument()
    const top = within(owner).getByRole('list', { name: 'Top fares' })
    const best = within(top).getAllByRole('listitem')[0]
    expect(best).toHaveTextContent('Separate tickets')
    expect(within(best).getByRole('link', { name: /Open to book/ })).toHaveAttribute('href', 'https://fares.example.com/3')
    expect(within(owner).getByRole('region', { name: 'Best on one ticket' })).toHaveTextContent('¥125,000')
    expect(owner).toHaveTextContent('Target ¥105,000')
    expect(owner).toHaveTextContent('Google: low')

    const together = screen.getByRole('region', { name: 'Together' })
    expect(together).toHaveTextContent('¥110,231 each, ¥220,461 for 2')
    expect(together).toHaveTextContent('5 days off (3 with remote days)')
  })

  it('says when the Trip is gone', async () => {
    renderTravel('/travel/trips/gone', { 'GET /api/travel/trips/gone': { status: 404, body: 'no such Trip' } })

    expect(await screen.findByText(/This Trip is gone/)).toBeInTheDocument()
  })
})

// A Stay as nando-server answers it, made up for tests.
function stay(fields: Record<string, unknown> = {}) {
  return {
    id: 's1', fareId: 'f1', tripId: 't1', party: 'with_companion', checkId: 'c1', foundAt: '2026-11-22T12:00:00Z',
    source: 'slicktrip', propertyId: 'p1', propertyName: 'Hotel One', area: 'By the beach', stars: 4, score: 8.5, reviews: 2400,
    roomType: 'Standard King', breakfastIncluded: false, freeCancellationUntil: '2027-05-05T14:59:00Z', extras: [],
    checkIn: '2027-05-12', checkOut: '2027-05-19', nights: 7, currency: 'JPY',
    sourceTotal: 200000, sourceIncludes: 'no', estimatedTotal: 260000, taxes: 37000, resortFee: 23000, estimated: true,
    bookingUrl: 'https://stays.example.com/1', tripTotal: 480461,
    ...fields,
  }
}

const stayStandard = {
  minStars: 4, minScore: 8.2, minReviews: 1000, freeCancellation: true,
  areas: 'Near the beach', propertyTypes: 'Hotels', mustHaves: ['A pool'], niceToHaves: ['A sea view', 'Breakfast'],
}

describe('Stays', () => {
  const together = (fields: Record<string, unknown> = {}) =>
    fare({ id: 'f1', party: 'with_companion', perPerson: 110231, total: 220461, leaveNeeded: { days: 5, withRemoteDays: 3 }, ...fields })

  it('shows Trip Totals by week, switching to Fares, and each top Fare\'s best Stays', async () => {
    const user = userEvent.setup()
    renderTravel('/travel/trips/t1', {
      'GET /api/travel/trips/t1': {
        status: 200,
        body: {
          trip: { ...trip, parties: [{ key: 'with_companion', adults: 2 }], stays: true, stayStandard },
          parties: [
            {
              key: 'with_companion', adults: 2, history: [{ day: '2026-11-22', perPerson: 110231 }],
              byWeek: [
                { week: '2027-05-10', fare: together(), tripTotal: { total: 480461, fare: together(), stay: stay() } },
                { week: '2027-05-17', fare: together({ id: 'f2', perPerson: 100000, total: 200000 }), tripTotal: null },
              ],
              top: [{
                ...together(),
                stays: [
                  stay({ extras: ['A sea view'], breakfastIncluded: true }),
                  stay({ id: 's2', propertyName: 'Hotel Two', estimated: false, sourceIncludes: 'yes', sourceTotal: 300000, estimatedTotal: 300000, taxes: null, resortFee: null, freeCancellationUntil: null, tripTotal: 520461 }),
                ],
              }],
              bestSingleTicket: null, verdicts: [], targetFare: null,
            },
          ],
        },
      },
    })

    const party = await screen.findByRole('region', { name: 'Together' })
    expect(party).toHaveTextContent('4★ or more, score 8.2+ from 1,000 reviews, free cancellation')
    expect(within(party).getByRole('listitem', { name: /Week of 10 May: trip total ≈¥480,461/ })).toBeInTheDocument()
    expect(within(party).getByRole('listitem', { name: /Week of 17 May: no stay yet/ })).toBeInTheDocument()
    await user.click(within(party).getByRole('radio', { name: 'Flights only' }))
    expect(within(party).getByRole('listitem', { name: /Week of 17 May: ¥100,000/ })).toBeInTheDocument()

    const stays = within(party).getByRole('list', { name: /Stays for/ })
    const [first, second] = within(stays).getAllByRole('listitem')
    expect(first).toHaveTextContent('Hotel One')
    expect(first).toHaveTextContent('4★ · 8.5 (2,400 reviews)')
    expect(first).toHaveTextContent('A sea view')
    expect(first).toHaveTextContent('Breakfast')
    expect(first).toHaveTextContent('Free cancellation until 5 May')
    expect(first).toHaveTextContent('Stay ≈¥260,000 (¥200,000 listed, before taxes)')
    expect(first).toHaveTextContent('Trip ≈¥480,461')
    expect(within(first).getByRole('link', { name: /Open Hotel One to book/ })).toHaveAttribute('href', 'https://stays.example.com/1')
    expect(second).toHaveTextContent('Stay ¥300,000')
    expect(second).not.toHaveTextContent('≈')
    expect(second).toHaveTextContent('No free cancellation')
    expect(second).toHaveTextContent('Trip ¥520,461')
  })

  it('shows no Stays, Trip Totals or switch for a Trip without Stays', async () => {
    renderTravel('/travel/trips/t1', {
      'GET /api/travel/trips/t1': {
        status: 200,
        body: {
          trip: { ...trip, stays: false, stayStandard },
          parties: [{
            key: 'owner', adults: 1, history: [{ day: '2026-11-22', perPerson: 112000 }],
            byWeek: [{ week: '2027-05-10', fare: fare(), tripTotal: null }],
            top: [{ ...fare(), stays: null }],
            bestSingleTicket: null, verdicts: [], targetFare: null,
          }],
        },
      },
    })

    const party = await screen.findByRole('region', { name: 'Just you' })
    expect(within(party).getByRole('listitem', { name: /Week of 10 May: ¥112,000/ })).toBeInTheDocument()
    expect(within(party).queryByRole('radio')).toBeNull()
    expect(within(party).queryByRole('list', { name: /Stays for/ })).toBeNull()
    expect(party).not.toHaveTextContent('Trip ')
  })

  it('says when no Stay meets the Stay Standard yet', async () => {
    renderTravel('/travel/trips/t1', {
      'GET /api/travel/trips/t1': {
        status: 200,
        body: {
          trip: { ...trip, parties: [{ key: 'with_companion', adults: 2 }], stays: true, stayStandard },
          parties: [{
            key: 'with_companion', adults: 2, history: [{ day: '2026-11-22', perPerson: 110231 }],
            byWeek: [{ week: '2027-05-10', fare: together(), tripTotal: null }],
            top: [{ ...together(), stays: [] }],
            bestSingleTicket: null, verdicts: [], targetFare: null,
          }],
        },
      },
    })

    const party = await screen.findByRole('region', { name: 'Together' })
    expect(within(party).getByRole('list', { name: 'Top fares' })).toHaveTextContent('No stay found for these dates yet')
    expect(within(party).getByRole('radio', { name: 'Flights only' })).toBeChecked()
  })

  it('says when free cancellation ends, or ended, and what a Stay\'s price leaves out', async () => {
    renderTravel('/travel/trips/t1', {
      'GET /api/travel/trips/t1': {
        status: 200,
        body: {
          trip: { ...trip, parties: [{ key: 'with_companion', adults: 2 }], stays: true, stayStandard },
          parties: [{
            key: 'with_companion', adults: 2, history: [{ day: '2026-11-22', perPerson: 110231 }],
            byWeek: [{ week: '2027-05-10', fare: together(), tripTotal: null }],
            top: [{
              ...together(),
              stays: [
                stay(),
                stay({ id: 's2', propertyName: 'Hotel Two', freeCancellationUntil: '2020-01-01T00:00:00Z', stars: 0, reviews: 0, score: 0,
                  estimated: false, estimatedTotal: 200000, sourceTotal: 200000, taxes: null, resortFee: null }),
              ],
            }],
            bestSingleTicket: null, verdicts: [], targetFare: null,
          }],
        },
      },
    })

    const stays = await screen.findByRole('list', { name: /Stays for ¥110,231 each/ })
    const [first, second] = within(stays).getAllByRole('listitem')
    expect(first).toHaveTextContent('Free cancellation until 5 May, 23:59')
    expect(second).toHaveTextContent('Free cancellation ended 1 Jan, 09:00')
    expect(second).toHaveTextContent('No reviews')
    expect(second).not.toHaveTextContent('0★')
    expect(second).toHaveTextContent('Stay ¥200,000 (listed, before taxes)')
  })

  it('shows the best Trip Total on the Home Card', async () => {
    renderTravel('/', {
      'GET /api/travel/cards': {
        status: 200,
        body: {
          cards: [
            { tripId: 't1', name: 'Beach week', party: 'with_companion', perPerson: 110231, trend: 'down', bestTripTotal: { total: 480461, fare: together(), stay: stay() } },
            { tripId: 't2', name: 'City break', party: 'owner', perPerson: 90000, trend: null, bestTripTotal: null },
          ],
        },
      },
    })

    expect(await screen.findByRole('link', { name: /Beach week/ })).toHaveTextContent('With a stay ≈¥480,461 for 2')
    expect(screen.getByRole('link', { name: /City break/ })).not.toHaveTextContent('With a stay')
  })
})

describe('Travel Settings Section', () => {
  it('shows when the Fare Checks come and who the Companion is, changed in the Travel chat', async () => {
    renderTravel('/settings', {
      'GET /api/travel/settings': {
        status: 200,
        body: {
          home: ['AAA'],
          companion: { name: 'Sam', calendars: [], workWeekdays: ['monday'], holidayCalendar: '', usualLeaveDays: 7, remoteDaysAbroad: 2 },
          serpApiMonthlyLimit: 250,
          dailyFareCheck: { enabled: true, time: '08:30' },
          weeklyFareCheck: { enabled: false, weekday: 'sunday', time: '10:00' },
        },
      },
    })

    const section = (await screen.findByRole('heading', { name: 'Travel' })).closest('section') as HTMLElement
    expect((await within(section).findByText('Daily Fare Check')).closest('div')).toHaveTextContent('08:30')
    expect(within(section).getByText('Weekly Fare Check').closest('div')).toHaveTextContent('Off')
    expect(within(section).getByText('Companion').closest('div')).toHaveTextContent('Sam')
    expect(section).toHaveTextContent('Travel chat')
  })
})

describe('Travel wording', () => {
  it('prices a Fare for the adults it was priced for, whatever the Party has now', () => {
    expect(farePrice({ total: 220461, perPerson: 110231 })).toBe('¥110,231 each, ¥220,461 for 2')
    expect(farePrice({ total: 112000, perPerson: 112000 })).toBe('¥112,000')
  })

  it('counts nights in the singular for one, and a stay of one length once', () => {
    expect(fareDates({ departDate: '2027-05-12', returnDate: '2027-05-13', nights: 1 })).toBe('Wed 12 May → Thu 13 May · 1 night')
    expect(stayLine({ min: 6, max: 9 })).toBe('6–9 nights')
    expect(stayLine({ min: 7, max: 7 })).toBe('7 nights')
  })
})
