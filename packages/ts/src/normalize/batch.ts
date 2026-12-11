import type { Card, CardsResult } from '../types.js'
import { arr, num, rec, str } from './common.js'

/** The multi-card answer `{data, not_found, invalid, failed, meta}`, with each card normalized by `toCard`. */
export function normalizeCards(body: unknown, toCard: (raw: unknown) => Card): CardsResult {
  const b = rec(body)
  const meta = rec(b.meta)
  const cards = arr(b.data).map(toCard)
  return {
    cards,
    aliases: Object.fromEntries(Object.entries(rec(b.aliases)).filter((e): e is [string, string] => typeof e[1] === 'string')),
    notFound: arr(b.not_found).map(str).filter((v): v is string => v !== null),
    invalid: arr(b.invalid).map((x) => {
      const r = rec(x)
      return { id: str(r.id) ?? '', error: str(r.error) ?? '', didYouMean: str(r.did_you_mean) }
    }),
    failed: arr(b.failed).map((x) => {
      const r = rec(x)
      return { id: str(r.id) ?? '', error: str(r.error) ?? '' }
    }),
    cost: num(meta.cost) ?? cards.length,
    maxBatch: num(meta.max_batch),
  }
}
