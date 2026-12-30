import assert from 'node:assert/strict'
import { beforeEach, describe, mock, test } from 'node:test'

process.env.KID_SECRET_KEY = 'kgs_test_secret'
process.env.KID_COOKIE_SECRET = 'cookie-secret'

const { CLAIM_COOKIE, kidHost } = await import('../src/modules/kid/constants')
const { openClaim, sealClaim } = await import('../src/modules/kid/service')
const { playerLoader } = await import('../src/modules/kid/loaders')
const { markChallengeEmailedAction, startOverAction } = await import('../src/modules/kid/actions')

declare global {
  var cookieJar: Map<string, string>
}

const session = { sessionId: 'session-1', status: 'ACTIVE', ageStatus: 'LEGAL_ADULT', permissions: [] }

function kidResponds(routes: Record<string, { status?: number; body: unknown }>) {
  return mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const url = new URL(input)
    const route = routes[url.pathname.replace('/api/v1', '') + url.search]
    if (!route) throw new Error(`unexpected k-ID call ${url.pathname}${url.search}`)
    return new Response(JSON.stringify(route.body), { status: route.status ?? 200 })
  })
}

beforeEach(() => {
  globalThis.cookieJar = new Map()
  mock.restoreAll()
})

describe('kidHost', () => {
  test('sends live keys to production and every other key to test', () => {
    assert.equal(kidHost('kgp_live_abc'), 'https://kai-api.k-id.com')
    assert.equal(kidHost('kgs_test_abc'), 'https://kai-api.test.k-id.com')
    assert.equal(kidHost(''), 'https://kai-api.test.k-id.com')
  })
})

describe('claim cookie', () => {
  test('opens what it sealed', () => {
    const claimed = { type: 'challenge' as const, id: 'challenge-1', emailed: true }
    assert.deepEqual(openClaim(sealClaim(claimed)), claimed)
  })

  test('rejects a cookie whose contents were changed', () => {
    const [, signature] = sealClaim({ type: 'session', id: 'session-1' }).split('.')
    const forged = Buffer.from(JSON.stringify({ type: 'session', id: 'someone-else' })).toString('base64url')
    assert.equal(openClaim(`${forged}.${signature}`), null)
  })

  test('rejects malformed cookies', () => {
    for (const sealed of ['', 'garbage', 'a.', '.b', 'a.b']) assert.equal(openClaim(sealed), null, sealed)
  })

  test('rejects a cookie signed with another secret', () => {
    const sealed = sealClaim({ type: 'session', id: 'session-1' })
    process.env.KID_COOKIE_SECRET = 'rotated'
    try {
      assert.equal(openClaim(sealed), null)
    } finally {
      process.env.KID_COOKIE_SECRET = 'cookie-secret'
    }
  })
})

describe('playerLoader', () => {
  const noPlayer = { session: null, challengeId: null }
  const withCookie = (claim: Parameters<typeof sealClaim>[0]) =>
    globalThis.cookieJar.set(CLAIM_COOKIE, sealClaim(claim))

  test('has no player without a cookie', async () => {
    const fetch = kidResponds({})
    assert.deepEqual(await playerLoader(), noPlayer)
    assert.equal(fetch.mock.callCount(), 0)
  })

  test('ignores a forged cookie without calling k-ID', async () => {
    const fetch = kidResponds({})
    globalThis.cookieJar.set(CLAIM_COOKIE, 'eyJ0eXBlIjoic2Vzc2lvbiJ9.forged')
    assert.deepEqual(await playerLoader(), noPlayer)
    assert.equal(fetch.mock.callCount(), 0)
  })

  test('loads the session with the secret key', async () => {
    const fetch = kidResponds({ '/session/get?sessionId=session-1': { body: session } })
    withCookie({ type: 'session', id: 'session-1' })
    assert.deepEqual(await playerLoader(), { session, challengeId: null })
    const [url, init] = fetch.mock.calls[0].arguments as [string, RequestInit]
    assert.match(url, /^https:\/\/kai-api\.test\.k-id\.com\//)
    assert.equal((init.headers as Record<string, string>).authorization, 'Bearer kgs_test_secret')
  })

  test('loads the session once the parent approves', async () => {
    kidResponds({
      '/challenge/get-status?challengeId=challenge-1': { body: { status: 'PASS', sessionId: 'session-1' } },
      '/session/get?sessionId=session-1': { body: session },
    })
    withCookie({ type: 'challenge', id: 'challenge-1', emailed: true })
    assert.deepEqual(await playerLoader(), { session, challengeId: null })
  })

  test('resumes a challenge that was emailed to the parent', async () => {
    kidResponds({ '/challenge/get-status?challengeId=challenge-1': { body: { status: 'IN_PROGRESS' } } })
    withCookie({ type: 'challenge', id: 'challenge-1', emailed: true })
    assert.deepEqual(await playerLoader(), { ...noPlayer, challengeId: 'challenge-1' })
  })

  test('does not resume a challenge that was never emailed', async () => {
    kidResponds({ '/challenge/get-status?challengeId=challenge-1': { body: { status: 'IN_PROGRESS' } } })
    withCookie({ type: 'challenge', id: 'challenge-1' })
    assert.deepEqual(await playerLoader(), noPlayer)
  })

  for (const claimed of [
    { type: 'session' as const, id: 'gone', path: '/session/get?sessionId=gone' },
    { type: 'challenge' as const, id: 'gone', path: '/challenge/get-status?challengeId=gone' },
  ]) {
    test(`sends the player back to the gate when k-ID no longer knows the ${claimed.type}`, async () => {
      kidResponds({ [claimed.path]: { status: 400, body: { error: 'NOT_FOUND' } } })
      withCookie({ type: claimed.type, id: claimed.id, emailed: true })
      assert.deepEqual(await playerLoader(), noPlayer)
    })
  }

  test('surfaces any other k-ID failure to the error page', async () => {
    kidResponds({ '/session/get?sessionId=session-1': { status: 503, body: { error: 'UNAVAILABLE' } } })
    withCookie({ type: 'session', id: 'session-1' })
    await assert.rejects(playerLoader(), /responded 503/)
  })

  test('gives every k-ID call a timeout', async () => {
    const fetch = kidResponds({ '/session/get?sessionId=session-1': { body: session } })
    withCookie({ type: 'session', id: 'session-1' })
    await playerLoader()
    const [, init] = fetch.mock.calls[0].arguments as [string, RequestInit]
    assert.ok(init.signal instanceof AbortSignal)
  })

  test('surfaces a k-ID call that timed out to the error page', async () => {
    mock.method(globalThis, 'fetch', async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
    })
    withCookie({ type: 'session', id: 'session-1' })
    await assert.rejects(playerLoader(), { name: 'TimeoutError' })
  })
})

describe('actions', () => {
  test('marks only the pending challenge as emailed', async () => {
    globalThis.cookieJar.set(CLAIM_COOKIE, sealClaim({ type: 'challenge', id: 'challenge-1' }))
    await markChallengeEmailedAction('challenge-2')
    assert.equal(openClaim(globalThis.cookieJar.get(CLAIM_COOKIE)!)?.emailed, undefined)
    await markChallengeEmailedAction('challenge-1')
    assert.equal(openClaim(globalThis.cookieJar.get(CLAIM_COOKIE)!)?.emailed, true)
  })

  test('start over clears the cookie', async () => {
    globalThis.cookieJar.set(CLAIM_COOKIE, sealClaim({ type: 'session', id: 'session-1' }))
    await startOverAction()
    assert.equal(globalThis.cookieJar.has(CLAIM_COOKIE), false)
  })
})
