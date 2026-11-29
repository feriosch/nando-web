import { formatDayAs } from '../../core/days'

// The types below mirror nando-server's internal/travel/API.md.

export type PartyKey = 'owner' | 'with_companion'

// One flight of a Fare's way; departs and arrives are local times, "YYYY-MM-DDTHH:MM".
export type Flight = { carrier: string; number: string; from: string; to: string; departs: string; arrives: string }

// One way of a Fare.
export type Leg = { flights: Flight[]; stops: number; durationMinutes: number }

// One priced round trip found for a Trip and Party. Prices are JPY.
export type Fare = {
  id: string
  tripId: string
  party: PartyKey
  source: string
  departDate: string
  returnDate: string
  nights: number
  outbound: Leg
  inbound: Leg
  separateTickets: boolean
  cabin: string
  bagsIncluded: boolean
  total: number
  perPerson: number
  bookingUrl: string
  leaveNeeded: { days: number; withRemoteDays: number } | null
}

// The bar a Trip's Stays must meet (ADR 0016): Nando enforces the numbers and free cancellation; the
// rest is the Owner's words.
export type StayStandard = {
  minStars: number
  minScore: number
  minReviews: number
  freeCancellation: boolean
  areas: string
  propertyTypes: string
  mustHaves: string[]
  niceToHaves: string[]
}

// One place to stay for a Fare's dates, in one room type and rate, for one room for its Party.
// Prices are JPY for the whole stay; estimatedTotal adds the taxes and resort fee its source leaves out.
export type Stay = {
  id: string
  fareId: string
  source: string
  propertyName: string
  area: string
  stars: number
  score: number
  reviews: number
  roomType: string
  breakfastIncluded: boolean
  freeCancellationUntil: string | null
  extras: string[]
  checkIn: string
  checkOut: string
  nights: number
  sourceTotal: number
  sourceIncludes: 'yes' | 'no' | 'unclear'
  estimatedTotal: number
  estimated: boolean
  bookingUrl: string
  tripTotal: number
}

// A Fare and a Stay for its dates, and what they cost together for the Party.
export type TripTotal = { total: number; fare: Fare; stay: Stay }

// A top Fare on a Trip's page, with its best Stays: null for a Trip without Stays.
export type TopFare = Fare & { stays: Stay[] | null }

export type TripStatus = 'watching' | 'booked' | 'dropped'

// A Party's line in GET /api/travel/trips.
export type PartySummary = {
  key: PartyKey
  adults: number
  best: Fare | null
  sinceLastWeek: number | null
  targetFare: number | null
  verdictLevel: string | null
  bestTripTotal?: TripTotal | null
}

// A Trip in GET /api/travel/trips.
export type TripSummary = {
  id: string
  name: string
  origins: string[]
  destinations: string[]
  status: TripStatus
  parties: PartySummary[]
}

// A Trip as the Tools answer it, the part the app shows.
export type Trip = {
  id: string
  name: string
  origins: string[]
  destinations: string[]
  nights: { min: number; max: number }
  windows: { from: string; to: string; note: string }[]
  status: TripStatus
  stays?: boolean
  stayStandard?: StayStandard
}

// A Price Verdict, the part the app shows.
export type PriceVerdict = { level: string; departDate: string; returnDate: string; typicalRange: number[] }

// A Party on GET /api/travel/trips/{id}.
export type PartyPage = {
  key: PartyKey
  adults: number
  history: { day: string; perPerson: number }[]
  byWeek: { week: string; fare: Fare; tripTotal?: TripTotal | null }[]
  top: TopFare[]
  bestSingleTicket: Fare | null
  verdicts: PriceVerdict[]
  targetFare: number | null
}

export type TripPage = { trip: Trip; parties: PartyPage[] }

// A Watching Trip's Home Card, from GET /api/travel/cards.
export type TravelCard = {
  tripId: string
  name: string
  party: PartyKey | null
  perPerson: number | null
  trend: 'down' | 'flat' | 'up' | null
  bestTripTotal?: TripTotal | null
}

// Travel's settings, from GET /api/travel/settings: the part the Settings Section shows.
export type TravelSettings = {
  companion: { name: string }
  dailyFareCheck?: { enabled: boolean; time: string }
  weeklyFareCheck?: { enabled: boolean; weekday: string; time: string }
}

// A price in yen for the Owner to read, such as "¥112,000".
export function yen(amount: number): string {
  return `¥${amount.toLocaleString('en-US')}`
}

// A change in yen, signed, such as "−¥10,000" or "+¥5,000".
export function yenChange(amount: number): string {
  if (amount === 0) return '±¥0'
  return `${amount < 0 ? '−' : '+'}${yen(Math.abs(amount))}`
}

const partyNames: Record<PartyKey, string> = { owner: 'Just you', with_companion: 'Together' }

// A Party for the Owner to read: "Just you" or "Together".
export function partyName(party: PartyKey): string {
  return partyNames[party]
}

// A Trip's route, such as "AAA → BBB".
export function route({ origins, destinations }: { origins: string[]; destinations: string[] }): string {
  return `${origins.join('/')} → ${destinations.join('/')}`
}

// A short day, such as "Wed 12 May".
export function shortDay(day: string): string {
  return `${formatDayAs(day, { weekday: 'short' })} ${formatDayAs(day, { day: 'numeric', month: 'short' })}`
}

// A number of nights, such as "1 night" or "7 nights".
export function nightsLine(nights: number): string {
  return `${nights} night${nights === 1 ? '' : 's'}`
}

// A Trip's stay, such as "6–9 nights", or "7 nights" when it can only be one length.
export function stayLine({ min, max }: { min: number; max: number }): string {
  return min === max ? nightsLine(min) : `${min}–${max} nights`
}

// A Fare's dates, such as "Wed 12 May → Wed 19 May · 7 nights".
export function fareDates(fare: Pick<Fare, 'departDate' | 'returnDate' | 'nights'>): string {
  return `${shortDay(fare.departDate)} → ${shortDay(fare.returnDate)} · ${nightsLine(fare.nights)}`
}

// How a way flies, such as "Nonstop, 8h" or "1 stop, 21h 30m".
export function legLine(leg: Leg): string {
  const stops = leg.stops === 0 ? 'Nonstop' : `${leg.stops} stop${leg.stops === 1 ? '' : 's'}`
  const hours = Math.floor(leg.durationMinutes / 60)
  const minutes = leg.durationMinutes % 60
  return `${stops}, ${hours}h${minutes ? ` ${minutes}m` : ''}`
}

// The airlines a Fare flies, by their codes, each once: "XX, YY".
export function carriers(fare: Fare): string {
  return [...new Set([...fare.outbound.flights, ...fare.inbound.flights].map((f) => f.carrier))].join(', ')
}

// How many adults a Fare was priced for (Nando rounds perPerson from total).
export function fareAdults(fare: Pick<Fare, 'total' | 'perPerson'>): number {
  return Math.round(fare.total / fare.perPerson)
}

// A price in yen marked "≈" when part of it is an estimate, such as "≈¥480,461".
export function estimate(amount: number, estimated: boolean): string {
  return `${estimated ? '≈' : ''}${yen(amount)}`
}

// A Trip Total for the Owner to read, such as "≈¥480,461 for 2" or "¥250,000".
export function tripTotalPrice({ total, fare, stay }: TripTotal): string {
  const adults = fareAdults(fare)
  return `${estimate(total, stay.estimated)}${adults > 1 ? ` for ${adults}` : ''}`
}

// Stars, such as "4★" or "4.5★".
export function starsLine(stars: number): string {
  return `${stars}★`
}

// A Stay's property, such as "4★ · 8.5 (2,400 reviews)", leaving out stars it has none of and the
// score without reviews: "No reviews".
export function propertyLine({ stars, score, reviews }: Pick<Stay, 'stars' | 'score' | 'reviews'>): string {
  const rated = reviews > 0 ? `${score} (${reviews.toLocaleString('en-US')} review${reviews === 1 ? '' : 's'})` : 'No reviews'
  return stars > 0 ? `${starsLine(stars)} · ${rated}` : rated
}

// A Stay's price for the stay, such as "Stay ≈¥260,000 (¥200,000 listed, before taxes)", "Stay
// ¥200,000 (listed, before taxes)" when nothing was added to a source's price without its taxes, or
// "Stay ¥300,000" when its source's price is all of it.
export function stayPrice(stay: Pick<Stay, 'estimated' | 'estimatedTotal' | 'sourceTotal' | 'sourceIncludes'>): string {
  const total = `Stay ${estimate(stay.estimatedTotal, stay.estimated)}`
  const listed = { yes: 'listed', no: 'listed, before taxes', unclear: 'listed, taxes unclear' }[stay.sourceIncludes]
  if (!stay.estimated) return stay.sourceIncludes === 'yes' ? total : `${total} (${listed})`
  return `${total} (${yen(stay.sourceTotal)} ${listed})`
}

// What a Stay Standard asks, such as "4★ or more, score 8.2+ from 1,000 reviews, free cancellation ·
// A pool", the Owner's must-haves in their words after the numbers, or "" when it asks nothing.
export function stayStandardLine(standard: StayStandard): string {
  const parts: string[] = []
  if (standard.minStars > 0) parts.push(`${starsLine(standard.minStars)} or more`)
  const reviews = standard.minReviews.toLocaleString('en-US')
  if (standard.minScore > 0) parts.push(`score ${standard.minScore}+${standard.minReviews > 0 ? ` from ${reviews} reviews` : ''}`)
  else if (standard.minReviews > 0) parts.push(`${reviews}+ reviews`)
  if (standard.freeCancellation) parts.push('free cancellation')
  return [parts.join(', '), ...standard.mustHaves].filter(Boolean).join(' · ')
}

// A Fare's price for the Owner to read: "¥112,000", or "¥110,231 each, ¥220,461 for 2". The adults
// are the Fare's own, as it was priced (Nando rounds perPerson from total), not the Party's now,
// which may have changed since.
export function farePrice(fare: Pick<Fare, 'total' | 'perPerson'>): string {
  const adults = fareAdults(fare)
  return adults > 1 ? `${yen(fare.perPerson)} each, ${yen(fare.total)} for ${adults}` : yen(fare.total)
}

// The Companion's days off for a Fare, such as "5 days off (3 with remote days)".
export function leaveLine({ days, withRemoteDays }: { days: number; withRemoteDays: number }): string {
  const off = `${days} day${days === 1 ? '' : 's'} off`
  return withRemoteDays < days ? `${off} (${withRemoteDays} with remote days)` : off
}

const statusNames: Record<TripStatus, string> = { watching: 'Watching', booked: 'Booked', dropped: 'Dropped' }

// A Trip's status for the Owner to read.
export function statusName(status: TripStatus): string {
  return statusNames[status]
}
