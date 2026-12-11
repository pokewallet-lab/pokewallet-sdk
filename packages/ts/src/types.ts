/**
 * Public, normalized types. Every object keeps the unmodified server value in `raw`.
 * Prices are `number | null`; the API sometimes sends numeric strings.
 */

export const GAME_CODES = ['mtg', 'ygo', 'cfv', 'dbs', 'fab', 'dgm', 'swu', 'lor', 'rft', 'cpk'] as const
export type GameCode = (typeof GAME_CODES)[number]

export interface TcgPrice {
  /** Finish (`Normal`, `Holofoil`, `Foil`...). Null for rows that have no finish. */
  variant: string | null
  low: number | null
  mid: number | null
  high: number | null
  market: number | null
  directLow: number | null
  updatedAt: string | null
  raw: unknown
}

export interface CardmarketPrice {
  variant: string | null
  avg: number | null
  low: number | null
  trend: number | null
  avg1: number | null
  avg7: number | null
  avg30: number | null
  updatedAt: string | null
  raw: unknown
}

export interface Card {
  /** `pk_…` (Pokémon), `op_…`, `<code>_…`, or a 64-character hex CardMarket id. Reuse as is. */
  id: string
  name: string
  cleanName: string | null
  number: string | null
  rarity: string | null
  cardType: string | null
  productType: string | null
  text: string | null
  variants: string[]
  /**
   * Set identifiers. `setId` is the numeric id (possibly negative); `setCode` the short code.
   * Source: `card_info.set_id` / `card_info.set_code`; for cards listed by a set, both come from the
   * response's `set` object.
   * One Piece search and detail answers carry neither, so both are null there.
   */
  setId: string | null
  setCode: string | null
  setName: string | null
  tcgplayer: { url: string | null; prices: TcgPrice[] } | null
  cardmarket: { productName: string | null; url: string | null; prices: CardmarketPrice[] } | null
  /** Game-specific fields: `hp`, `attacks`, `p`, `t`, `ext_color`... as sent by the API. */
  info: Record<string, unknown>
  /**
   * Pokémon only. The language the text fields are in: set when `lang` was requested, `en` when the card
   * has no translation in that language. Null when `lang` was not requested.
   */
  language: string | null
  /**
   * Pokémon only. What exists for this card, per language: `data` (name, rarity, attacks, text) and/or
   * `image`. `en` is always there. Empty for One Piece and the ten games.
   */
  languages: Record<string, CardLanguageParts[]>
  /** The card's images block. Null when the answer has none (One Piece). */
  image: CardImage | null
  raw: unknown
}

export type CardLanguageParts = 'data' | 'image'

export interface CardImage {
  /** Languages the card has an image in (`images.languages`). */
  languages: string[]
  /**
   * Relative path of the image in the requested language, for example `/images/pk_…?lang=it`. It is
   * `/images/pk_…` when the card has no image in that language. Present when `lang` was requested.
   * Pass it to `imageUrl()`; the request still needs the API key header.
   */
  path: string | null
  /** Language of the image at `path`. Present when `lang` was requested. */
  language: string | null
}

export interface SetSummary {
  /** Numeric set id as a string (`set_id`; `group_id` for One Piece). */
  id: string
  code: string | null
  name: string
  /** Free text. Pokémon uses `eng`/`jap`/`chn`, One Piece `en`/`jp`. */
  language: string | null
  releaseDate: string | null
  cardCount: number | null
  sealedCount: number | null
  raw: unknown
}

export interface Page<T> {
  items: T[]
  page: number
  limit: number
  total: number
  /** Computed from `total` and `limit`, so it is always a finite number. */
  totalPages: number
}

export interface SearchPage extends Page<Card> {
  /** Pokémon and games: the candidate list was cut at its cap, refine the query instead of paging. Always false for One Piece. */
  truncated: boolean
}

export interface SetPage extends Page<Card> {
  set: SetSummary
}

export interface PriceRow {
  id: string
  number: string | null
  name: string
  variant: string | null
  productType: string | null
  tcgplayer: TcgPrice | null
  cardmarket: CardmarketPrice | null
}

export interface SetPrices {
  source: string
  setId: string | null
  setCode: string | null
  rows: PriceRow[]
  total: number
  raw: unknown
}

export interface SetRef {
  id: string | null
  code: string | null
  name: string | null
}

export interface PriceStats {
  avg: number | null
  min: number | null
  max: number | null
  mostExpensive: { id: string | null; name: string | null; price: number | null } | null
  trendDirection: string | null
}

export interface SetStatistics {
  set: SetRef & { totalCards: number | null }
  tcgplayer: PriceStats | null
  cardmarket: PriceStats | null
  rarityBreakdown: Record<string, number>
  raw: unknown
}

export interface CompletionValue {
  set: SetRef & { totalCards: number | null }
  tcgplayer: { currency: string | null; low: number | null; market: number | null; high: number | null } | null
  cardmarket: { currency: string | null; low: number | null; avg: number | null; trend: number | null } | null
  byRarity: Record<string, { count: number; totalCost: number | null }>
  note: string | null
  raw: unknown
}

export interface TrendingSet {
  set: SetRef
  cardCount: number | null
  /** As sent: `+446.7%`. */
  change: string | null
  changePct: number | null
  avgPriceCurrent: number | null
  avgPricePrevious: number | null
  topMovers: Array<{ name: string | null; change: string | null }>
  raw: unknown
}

export interface TopCard {
  id: string
  name: string
  number: string | null
  rarity: string | null
  setName: string | null
  setId: string | null
  setCode: string | null
  price: number | null
  change7d: string | null
  raw: unknown
}

export interface HistoryPoint {
  /** Snapshot price keyed by days back: 7, 14, 30, 60, 120. */
  price: Record<number, number | null>
  change: Record<number, string | null>
  current: Record<string, number | null>
  lastUpdated: string | null
}

export interface PriceHistory {
  id: string
  name: string | null
  tcgplayer: Record<string, HistoryPoint> | null
  cardmarket: Record<string, HistoryPoint> | null
  raw: unknown
}

/**
 * `lang` (Pokémon only) returns names, rarity, attacks and text in that language: `de es fr it pt ko zh-cn zh-tw th id`.
 * `en` and `ja` are the default. Translations can be partial (some fields stay in English), and a card
 * without a translation is served in English: see `Card.language` and `Card.languages`.
 */
export type SearchOptions = { page?: number; limit?: number; lang?: string }
export type SetOptions = { page?: number; limit?: number; language?: string; lang?: string }
export type CardOptions = { lang?: string }

/**
 * Several cards in one request (`cards(ids)`). `cards` keeps the requested order, duplicates once.
 * Cards and `notFound` ids cost one request each; `invalid` and `failed` are free.
 */
export interface CardsResult {
  cards: Card[]
  /** Each id you sent that differs from the `id` of the card returned (other capitals, another id of the same card) → that `id`. */
  aliases: Record<string, string>
  /** Valid ids that match no card, as sent (charged, like a single card that is not found). */
  notFound: string[]
  /** Ids that are not card ids of this game; `didYouMean` is the route of the game they belong to. */
  invalid: { id: string; error: string; didYouMean: string | null }[]
  /** Cards that could not be loaded right now: retry them. */
  failed: { id: string; error: string }[]
  /** Quota used: one per card returned and per id not found. */
  cost: number
  /** Most ids this account can send in one request (25 free, 50 pro, 100 ultra/business/trial). */
  maxBatch: number | null
}
export type PricesOptions = { source?: 'tcg' | 'cm' }
export type StatisticsOptions = { variant?: 'normal' | 'foil' }
export type TrendingOptions = { period?: '7d'; limit?: number }
export type TopCardsOptions = { metric?: 'price' | 'growth'; source?: 'tcg' | 'cm'; limit?: number }

export interface Game {
  /** Route prefix and `game` code: `mtg`, `ygo`, ... */
  code: GameCode
  name: string
  /** Free routes, keyed by role: `sets`, `set`, `card`, `search`, `image`. */
  endpoints: Record<string, string>
  /** Plan-gated routes: `prices`, `statistics`, `completion_value`, `trending`, `top_cards`. */
  proEndpoints: Record<string, string>
  raw: unknown
}

export interface HealthCheck {
  /** `healthy`, `degraded` or `unhealthy`. */
  status: string
  /** Set by the server when the check failed or is limited. */
  message: string | null
  responseTime: number | null
}

export interface Health {
  /** Overall status: `healthy` or `unhealthy`. Only the database and storage are critical. */
  status: string
  timestamp: string | null
  version: string | null
  /** Per-service checks: `database`, `cache`, `storage`. */
  checks: Record<string, HealthCheck>
  responseTime: number | null
  region: string | null
  message: string | null
  raw: unknown
}
