import { ambiguousSetError, isDisambiguation } from '../error-map.js'
import type { HttpClient } from '../http.js'
import { arr, num, rec } from '../normalize/common.js'
import { normalizeCard } from '../normalize/card.js'
import { normalizeCards } from '../normalize/batch.js'
import {
  normalizeCompletionValue,
  normalizeSetPrices,
  normalizeStatistics,
  normalizeTopCards,
  normalizeTrending,
} from '../normalize/pro.js'
import { normalizeSet } from '../normalize/sets.js'
import { makePage, paginate } from '../pagination.js'
import type {
  Card,
  CardOptions,
  CardsResult,
  CompletionValue,
  PricesOptions,
  SearchOptions,
  SearchPage,
  SetOptions,
  SetPage,
  SetPrices,
  SetStatistics,
  SetSummary,
  StatisticsOptions,
  TopCard,
  TopCardsOptions,
  TrendingOptions,
  TrendingSet,
} from '../types.js'
import { checkIds, checkLang, checkLimit, checkPage, checkPeriod, checkText, checkVariant, rejectLang, seg } from '../validation.js'
import { LIMITS, type World } from './world.js'

export interface CardWorldConfig {
  /** Route prefix: `''` for Pokémon, `/mtg` for a game. */
  prefix: string
  /** Minimum search length: the games reject queries shorter than 2 characters. */
  minQuery: number
  /** Only Pokémon translates card data, so only Pokémon takes `lang`. */
  translations?: boolean
}

/** Pokémon and the ten games share one response shape, so one class serves them all. */
export class CardWorld implements World {
  constructor(
    protected readonly http: HttpClient,
    protected readonly config: CardWorldConfig,
  ) {}

  protected path(rest: string): string {
    return `${this.config.prefix}${rest}`
  }

  /** The `lang` query value: validated and normalized for Pokémon, rejected everywhere else. */
  protected lang(lang: string | undefined): string | undefined {
    if (this.config.translations) return checkLang(lang)
    rejectLang(lang)
    return undefined
  }

  async search(q: string, options: SearchOptions = {}): Promise<SearchPage> {
    const body = rec(
      await this.http.get(this.path('/search'), {
        q: checkText('q', q, this.config.minQuery),
        page: checkPage(options.page),
        limit: checkLimit(options.limit, LIMITS.search),
        lang: this.lang(options.lang),
      }),
    )
    const p = rec(body.pagination)
    const items = arr(body.results).map((c) => normalizeCard(c))
    const page = makePage(items, { page: num(p.page) ?? 1, limit: num(p.limit) ?? items.length, total: num(p.total) ?? items.length })
    return { ...page, truncated: rec(body.metadata).truncated === true }
  }

  searchAll(q: string, options: { limit?: number; lang?: string; maxItems?: number } = {}): AsyncGenerator<Card, void, undefined> {
    return paginate((page) => this.search(q, { page, limit: options.limit, lang: options.lang }), { maxItems: options.maxItems })
  }

  async card(id: string, options: CardOptions = {}): Promise<Card> {
    return normalizeCard(await this.http.get(this.path(`/cards/${seg(id)}`), { lang: this.lang(options.lang) }))
  }

  async cards(ids: readonly string[], options: CardOptions = {}): Promise<CardsResult> {
    // GET with the ids in the URL: 100 ids are about 10 KB, well under the URL limit.
    const body = await this.http.get(this.path('/cards'), { ids: checkIds(ids).join(','), lang: this.lang(options.lang) })
    return normalizeCards(body, (c) => normalizeCard(c))
  }

  async sets(options: { language?: string } = {}): Promise<SetSummary[]> {
    const body = rec(await this.http.get(this.path('/sets'), { language: options.language }))
    return arr(body.data).map(normalizeSet)
  }

  async set(code: string, options: SetOptions = {}): Promise<SetPage> {
    const body = rec(
      await this.http.get(this.path(`/sets/${seg(code)}`), {
        page: checkPage(options.page),
        limit: checkLimit(options.limit, LIMITS.set),
        language: options.language,
        lang: this.lang(options.lang),
      }),
    )
    // 200 with a candidate list instead of cards: same condition as the 300/409 answers.
    if (isDisambiguation(body)) throw ambiguousSetError(200, body)
    const set = normalizeSet(body.set)
    // A set listing names its set once: use the set object for every card.
    const ctx = { setId: set.id || null, setCode: set.code }
    const items = arr(body.cards).map((c) => normalizeCard(c, ctx))
    const p = rec(body.pagination)
    const page = makePage(items, { page: num(p.page) ?? 1, limit: num(p.limit) ?? items.length, total: num(p.total) ?? items.length })
    return { ...page, set }
  }

  setCards(code: string, options: { limit?: number; language?: string; lang?: string; maxItems?: number } = {}): AsyncGenerator<Card, void, undefined> {
    return paginate((page) => this.set(code, { page, limit: options.limit, language: options.language, lang: options.lang }), {
      maxItems: options.maxItems,
    })
  }

  async prices(code: string, options: PricesOptions = {}): Promise<SetPrices> {
    return normalizeSetPrices(await this.http.get(this.path(`/prices/${seg(code)}`), { source: options.source }))
  }

  async statistics(code: string, options: StatisticsOptions = {}): Promise<SetStatistics> {
    return normalizeStatistics(await this.http.get(this.path(`/sets/${seg(code)}/statistics`), { variant: checkVariant(options.variant) }))
  }

  async completionValue(code: string): Promise<CompletionValue> {
    return normalizeCompletionValue(await this.http.get(this.path(`/sets/${seg(code)}/completion-value`)))
  }

  async trending(options: TrendingOptions = {}): Promise<TrendingSet[]> {
    const period = checkPeriod(options.period)
    return normalizeTrending(await this.http.get(this.path('/sets/trending'), { period, limit: checkLimit(options.limit, LIMITS.trending) }))
  }

  async topCards(options: TopCardsOptions = {}): Promise<TopCard[]> {
    return normalizeTopCards(
      await this.http.get(this.path('/analytics/top-cards'), {
        metric: options.metric,
        source: options.source,
        limit: checkLimit(options.limit, LIMITS.topCards),
      }),
    )
  }
}

