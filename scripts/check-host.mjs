import assert from 'node:assert/strict'

let importCounter = 0

function loadPlugin() {
  importCounter += 1
  return import(`../index.js?check-host=${importCounter}`)
}

function hostContext(account) {
  const routes = new Map()
  const services = new Map()
  if (account !== undefined) services.set('deepseekAccount', account)
  return {
    routes,
    ctx: {
      get(service) { return services.get(service) },
      effect(effect) { effect() },
      webServer: {
        register(route) {
          routes.set(route.path, route)
          return () => {}
        },
      },
      connection: { requestRejection: () => undefined },
    },
  }
}

function request(path) {
  return new Request(`http://localhost${path}`, { headers: { host: 'localhost' } })
}

function platformOk(data = {}) {
  return new Response(JSON.stringify({
    code: 0,
    data: { biz_code: 0, biz_data: data },
  }), { status: 200, headers: { 'content-type': 'application/json' } })
}

// A failed history read must keep its real error code and retry after a minute,
// not stay cached for the regular ten-minute success TTL.
{
  const realFetch = globalThis.fetch
  const realNow = Date.now
  let now = realNow()
  Date.now = () => now
  try {
    let calls = 0
    globalThis.fetch = async () => {
      calls += 1
      return new Response('', { status: 401 })
    }
    const { ctx, routes } = hostContext({
      getPlatformSession: async () => ({ origin: 'https://example.test', token: 'token' }),
    })
    const { apply } = await loadPlugin()
    apply(ctx)
    for (const path of [
      '/dsh-pulse/state',
      '/dsh-pulse/history',
      '/dsh-pulse/update',
      '/dsh-pulse/workspaces',
    ]) {
      assert.equal(routes.get(path).auth, 'required')
    }
    const handler = routes.get('/dsh-pulse/history').resource
    const first = await (await handler(request('/dsh-pulse/history'))).json()
    assert.equal(first.ok, false)
    assert.equal(first.error.code, 'unauthorized')
    assert.equal(calls, 14)
    const cached = await (await handler(request('/dsh-pulse/history'))).json()
    assert.equal(cached.error.code, 'unauthorized')
    assert.equal(calls, 14)
    now += 60_001
    const retried = await (await handler(request('/dsh-pulse/history'))).json()
    assert.equal(retried.error.code, 'unauthorized')
    assert.equal(calls, 28)
  } finally {
    globalThis.fetch = realFetch
    Date.now = realNow
  }
}

// One failed day is marked as failed instead of masquerading as a real zero.
{
  const realFetch = globalThis.fetch
  let amountCalls = 0
  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (url.pathname.endsWith('/amount')) {
      amountCalls += 1
      if (amountCalls === 1) return new Response('', { status: 401 })
      return platformOk({ series: [] })
    }
    if (url.pathname.endsWith('/cost')) return platformOk({ data: [] })
    throw new Error(`unexpected request: ${url}`)
  }
  try {
    const { ctx, routes } = hostContext({
      getPlatformSession: async () => ({ origin: 'https://example.test', token: 'token' }),
    })
    const { apply } = await loadPlugin()
    apply(ctx)
    const handler = routes.get('/dsh-pulse/history').resource
    const body = await (await handler(request('/dsh-pulse/history?refresh=1'))).json()
    assert.equal(body.ok, true)
    assert.equal(body.partial, true)
    assert.equal(body.partialError, 'unauthorized')
    assert.equal(body.costUnavailable, false)
    assert.equal(body.days.length, 14)
    assert.equal(body.days[0].failed, true)
    assert.equal(body.days[1].failed, false)
  } finally {
    globalThis.fetch = realFetch
  }
}

// A cost-only failure keeps token data but reports that cost is unavailable.
{
  const realFetch = globalThis.fetch
  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (url.pathname.endsWith('/amount')) return platformOk({ series: [] })
    if (url.pathname.endsWith('/cost')) return new Response('', { status: 503 })
    throw new Error(`unexpected request: ${url}`)
  }
  try {
    const { ctx, routes } = hostContext({
      getPlatformSession: async () => ({ origin: 'https://example.test', token: 'token' }),
    })
    const { apply } = await loadPlugin()
    apply(ctx)
    const handler = routes.get('/dsh-pulse/history').resource
    const body = await (await handler(request('/dsh-pulse/history?refresh=1'))).json()
    assert.equal(body.ok, true)
    assert.equal(body.partial, true)
    assert.equal(body.partialError, 'server')
    assert.equal(body.costUnavailable, true)
    assert.equal(body.days.every(day => day.failed === false), true)
  } finally {
    globalThis.fetch = realFetch
  }
}

function statePlatformResponse(url, balance) {
  if (url.pathname.endsWith('/get_user_summary')) {
    return platformOk({ normal_wallets: [{ currency: 'CNY', balance }] })
  }
  if (url.pathname.endsWith('/amount')) return platformOk({ series: [] })
  if (url.pathname.endsWith('/cost')) return platformOk({ data: [] })
  throw new Error(`unexpected request: ${url}`)
}

// A forced refresh must start a new request instead of reusing the in-flight
// one, and the older response must not overwrite the newer cached payload.
{
  const realFetch = globalThis.fetch
  let calls = 0
  const pending = []
  globalThis.fetch = (input) => {
    calls += 1
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (calls <= 3) {
      return new Promise((resolve) => { pending.push({ resolve, url }) })
    }
    return Promise.resolve(statePlatformResponse(url, '2'))
  }
  try {
    const { ctx, routes } = hostContext({
      getPlatformSession: async () => ({ origin: 'https://example.test', token: 'token' }),
    })
    const { apply } = await loadPlugin()
    apply(ctx)
    const handler = routes.get('/dsh-pulse/state').resource
    const firstResponse = handler(request('/dsh-pulse/state'))
    while (pending.length < 3) await new Promise((resolve) => setImmediate(resolve))
    assert.equal(calls, 3)

    const forcedBody = await (await handler(request('/dsh-pulse/state?refresh=1'))).json()
    assert.equal(forcedBody.ok, true)
    assert.equal(forcedBody.data.balance, 2)
    assert.equal(typeof forcedBody.data.dayKey, 'string')
    assert.equal(calls, 6)

    for (const item of pending) item.resolve(statePlatformResponse(item.url, '1'))
    const firstBody = await (await firstResponse).json()
    assert.equal(firstBody.ok, true)
    assert.equal(firstBody.data.balance, 1)
    assert.equal(firstBody.data.dayKey, forcedBody.data.dayKey)

    const cachedBody = await (await handler(request('/dsh-pulse/state'))).json()
    assert.equal(cachedBody.data.balance, 2)
    assert.equal(calls, 6)
  } finally {
    globalThis.fetch = realFetch
  }
}

// While a forced refresh is in flight, a non-forced call must join it rather
// than return the older still-valid cache and supersede the forced response.
{
  const realFetch = globalThis.fetch
  let calls = 0
  const pending = []
  globalThis.fetch = (input) => {
    calls += 1
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (calls <= 3) return Promise.resolve(statePlatformResponse(url, '1'))
    if (calls <= 6) return new Promise((resolve) => { pending.push({ resolve, url }) })
    throw new Error('unexpected extra request')
  }
  try {
    const { ctx, routes } = hostContext({
      getPlatformSession: async () => ({ origin: 'https://example.test', token: 'token' }),
    })
    const { apply } = await loadPlugin()
    apply(ctx)
    const handler = routes.get('/dsh-pulse/state').resource
    const initial = await (await handler(request('/dsh-pulse/state'))).json()
    assert.equal(initial.data.balance, 1)

    const forcedResponse = handler(request('/dsh-pulse/state?refresh=1'))
    while (pending.length < 3) await new Promise((resolve) => setImmediate(resolve))
    let nonForcedSettled = false
    const nonForcedResponse = handler(request('/dsh-pulse/state'))
    nonForcedResponse.then(() => { nonForcedSettled = true })
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(nonForcedSettled, false)

    for (const item of pending) item.resolve(statePlatformResponse(item.url, '2'))
    const forced = await (await forcedResponse).json()
    const nonForced = await (await nonForcedResponse).json()
    assert.equal(forced.data.balance, 2)
    assert.equal(nonForced.data.balance, 2)
    assert.equal(calls, 6)
  } finally {
    globalThis.fetch = realFetch
  }
}

// An in-flight request for the previous credentials must not refill lastGood
// after invalidation and then leak as stale data for the next account.
{
  const realFetch = globalThis.fetch
  let token = 'old'
  let releaseChange
  const changed = new Promise((resolve) => { releaseChange = resolve })
  const account = {
    async *watch() {
      yield { type: 'snapshot' }
      await changed
      yield { type: 'credentials-changed' }
      await new Promise(() => {})
    },
    async getPlatformSession() {
      return { origin: 'https://example.test', token }
    },
  }
  const { ctx, routes } = hostContext(account)
  const { apply } = await loadPlugin()
  apply(ctx)
  await new Promise((resolve) => setTimeout(resolve, 0))

  const pending = []
  globalThis.fetch = async (_url, options) => {
    if (options.headers['x-dsh-auth-token'] === 'old') {
      return new Promise((resolve) => { pending.push(resolve) })
    }
    throw new Error('new account offline')
  }
  try {
    const handler = routes.get('/dsh-pulse/state').resource
    const firstResponse = handler(request('/dsh-pulse/state'))
    while (pending.length < 3) await new Promise((resolve) => setImmediate(resolve))
    token = 'new'
    releaseChange()
    await new Promise((resolve) => setTimeout(resolve, 0))
    const secondBody = await (await handler(request('/dsh-pulse/state'))).json()
    assert.equal(secondBody.ok, false)
    assert.equal(secondBody.error.code, 'network')
    assert.equal(secondBody.stale, null)
    assert.equal(typeof secondBody.accountVersion, 'number')

    for (const resolve of pending) resolve(platformOk({}))
    const firstBody = await (await firstResponse).json()
    assert.equal(firstBody.ok, true)
    assert.notEqual(firstBody.accountVersion, secondBody.accountVersion)

    const thirdBody = await (await handler(request('/dsh-pulse/state?refresh=1'))).json()
    assert.equal(thirdBody.ok, false)
    assert.equal(thirdBody.stale, null)
    assert.equal(thirdBody.accountVersion, secondBody.accountVersion)
  } finally {
    globalThis.fetch = realFetch
  }
}

console.log('host cache checks ok')
