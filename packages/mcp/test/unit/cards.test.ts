import { describe, expect, it } from 'vitest'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { buildServer } from '../../src/server.js'
import { cardSummary } from '../../src/shape.js'
import { PokeWallet } from '@pokewallet/sdk'
import { fixture, stubFetch, type Reply } from './helpers.js'

const KEY = 'pk_test_not_a_real_key'

async function connect(replies: Reply[]) {
  const urls: string[] = []
  const inner = stubFetch(replies)
  const fetchImpl = ((input: string | URL | Request, init?: RequestInit) => {
    urls.push(String(input))
    return inner(input, init)
  }) as typeof fetch
  const server = buildServer(KEY, { fetch: fetchImpl })
  const [a, b] = InMemoryTransport.createLinkedPair()
  await server.connect(a)
  const client = new Client({ name: 'unit', version: '0.0.0' })
  await client.connect(b)
  const call = async (name: string, args: Record<string, unknown>) => {
    const res = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: Array<{ text: string }> }
    const text = res.content.map((c) => c.text).join('\n')
    return { isError: res.isError === true, text, json: () => JSON.parse(text) }
  }
  return { call, urls, client }
}

const batch = (data: unknown[], extra: Record<string, unknown> = {}) => ({
  success: true,
  data,
  not_found: [],
  invalid: [],
  failed: [],
  meta: { requested: data.length, returned: data.length, cost: data.length, max_batch: 100 },
  ...extra,
})

describe('get_cards', () => {
  it('asks the API once and returns one summary per card, as search_cards does', async () => {
    const { call, urls } = await connect([
      { body: batch([fixture('pokemon-card')], { not_found: ['pk_gone'], invalid: [{ id: 'op_x', error: 'Invalid card id', did_you_mean: '/op/cards/op_x' }] }) },
    ])
    const r = await call('get_cards', { ids: ['pk_a', 'pk_gone', 'op_x'], lang: 'it' })
    expect(r.isError).toBe(false)
    expect(urls).toHaveLength(1)
    expect(urls[0]).toBe('https://api.pokewallet.io/cards?ids=pk_a%2Cpk_gone%2Cop_x&lang=it')
    const pw = new PokeWallet({ apiKey: KEY, fetch: stubFetch([{ body: fixture('pokemon-card') }]) })
    const expected = JSON.parse(JSON.stringify(cardSummary(await pw.pokemon.card('pk_a'))))
    expect(r.json()).toEqual({
      game: 'pokemon',
      cost: 1,
      cards: [expected],
      notFound: ['pk_gone'],
      invalid: [{ id: 'op_x', error: 'Invalid card id', tryRoute: '/op/cards/op_x' }],
    })
  })

  it('routes the other worlds and leaves out empty lists', async () => {
    const { call, urls } = await connect([{ body: batch([fixture('op-card')]) }, { body: batch([]) }])
    const op = (await call('get_cards', { ids: ['op_abc'], game: 'onepiece' })).json()
    expect(urls[0]).toBe('https://api.pokewallet.io/op/cards?ids=op_abc')
    expect(op).toMatchObject({ game: 'onepiece', cost: 1, cards: [{ number: 'OP01-001' }] })
    expect(op).not.toHaveProperty('notFound')
    await call('get_cards', { ids: ['mtg_a'], game: 'mtg' })
    expect(urls[1]).toBe('https://api.pokewallet.io/mtg/cards?ids=mtg_a')
  })

  it('reports failed ids and the batch 429 as data the model can act on', async () => {
    const f = await connect([{ body: batch([], { failed: [{ id: 'pk_a', error: 'Temporarily unavailable' }] }) }])
    expect((await f.call('get_cards', { ids: ['pk_a'] })).json()).toMatchObject({ failed: { ids: ['pk_a'] } })
    const q = await connect([{ status: 429, body: { error: 'Rate limit exceeded', message: 'x', cost_required: 40, remaining: { hourly: 12, daily: 400 } } }])
    const r = await q.call('get_cards', { ids: ['pk_a', 'pk_b'] })
    expect(r.isError).toBe(true)
    expect(r.text).toBe('This batch needs 40 requests of your quota and 12 are left: nothing was charged. Send fewer ids (at most 12) or wait for the window to reset.')
  })

  it('rejects empty lists, more than 100 ids and lang on another game without calling the API', async () => {
    const { call, urls } = await connect([{ body: batch([]) }])
    expect((await call('get_cards', { ids: [] })).isError).toBe(true)
    expect((await call('get_cards', { ids: Array.from({ length: 101 }, (_, i) => `pk_${i}`) })).isError).toBe(true)
    expect((await call('get_cards', { ids: ['op_a'], game: 'onepiece', lang: 'it' })).isError).toBe(true)
    expect(urls).toHaveLength(0)
  })

  it('is listed as a read-only tool that mentions the per-card cost', async () => {
    const { client } = await connect([{ body: {} }])
    const tool = (await client.listTools()).tools.find((t) => t.name === 'get_cards')!
    expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false })
    expect(tool.description).toMatch(/per card returned/)
  })
})
