import { readFileSync } from 'node:fs'
import { createWorkspaceResolver, pathTail } from './workspace-usage.js'

/**
 * Host half of the DeepSeek Pulse bundle.
 *
 * Reads DeepSeek Platform billing data through DSH's signed-in account service
 * (`getPlatformSession`, Host-only) and serves two read-only aggregates for the
 * floating Pulse card: today's wallet/usage snapshot and a 14-day daily history
 * for the heatmap. The login token stays in this process; the page receives
 * only wallet and usage numbers.
 */

export const name = 'deepseek-pulse'
export const inject = ['webServer']

// The platform API expects the official web client version header.
const PLATFORM_CLIENT_VERSION = '1.0.0'
const ROUTE_PATH = '/dsh-pulse/state'
const HISTORY_ROUTE_PATH = '/dsh-pulse/history'
const UPDATE_ROUTE_PATH = '/dsh-pulse/update'
const WORKSPACE_ROUTE_PATH = '/dsh-pulse/workspaces'
const WORKSPACE_CACHE_MS = 60_000
const WORKSPACE_RETRY_MS = 15_000
const WORKSPACE_READ_CONCURRENCY = 8
const UPDATE_SOURCE_URL = 'https://raw.githubusercontent.com/Kelsonz/dsh-pulse-harness-plugin/main/package.json'
const UPDATE_PAGE_URL = 'https://github.com/Kelsonz/dsh-pulse-harness-plugin'
const UPDATE_CACHE_MS = 6 * 60 * 60 * 1000
const UPDATE_RETRY_MS = 30 * 60 * 1000
const HISTORY_DAYS = 14
const HISTORY_CACHE_MS = 10 * 60 * 1000
const HISTORY_RETRY_MS = 60_000
const TZ_OFFSET_MS = 8 * 60 * 60 * 1000 // Asia/Shanghai; the card is defined in Beijing time.
const TZ_OFFSET_SECONDS = TZ_OFFSET_MS / 1000
const SUCCESS_CACHE_MS = 60_000
const FAILURE_CACHE_MS = 10_000
const STALE_MAX_MS = 24 * 60 * 60 * 1000
const REQUEST_TIMEOUT_MS = 15_000
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
  + 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'

const LOCAL_PACKAGE = (() => {
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
    return { name: typeof pkg.name === 'string' ? pkg.name : '@local/dsh-pulse', version: pkg.version }
  } catch {
    return { name: '@local/dsh-pulse', version: '0.0.0' }
  }
})()
const LOCAL_VERSION = LOCAL_PACKAGE.version

class PlatformError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

let cachedPayload = null
let cachedAt = 0
let cachedTtl = 0
let inflight = null
let stateRequestSerial = 0
let lastGood = null
let lastGoodAt = 0
let historyPayload = null
let historyAt = 0
let historyTtl = 0
let historyInflight = null
let historyRequestSerial = 0
let cacheGeneration = 0
let updatePayload = null
let updateAt = 0
let updateInflight = null
let workspacePayload = null
let workspaceAt = 0
let workspaceInflight = null
let workspaceRequestSerial = 0

export function apply(ctx) {
  const account = ctx.get('deepseekAccount')
  if (account !== undefined && typeof account.watch === 'function') {
    ctx.effect(() => {
      const abort = new AbortController()
      void consumeAccountUpdates(account, abort.signal)
      return () => abort.abort()
    }, 'deepseek-pulse: credential changes')
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_PATH,
    auth: 'required',
    resource: async (request) => {
      const method = (request.method || 'GET').toUpperCase()
      if (method !== 'GET' && method !== 'HEAD') {
        return json({ ok: false, error: { code: 'method-not-allowed' } }, 405)
      }
      try {
        const force = new URL(request.url).searchParams.get('refresh') === '1'
        return json(await stateFor(ctx, force), 200)
      } catch {
        return json({ ok: false, error: { code: 'server' }, stale: staleData() }, 200)
      }
    },
  }), 'deepseek-pulse: platform snapshot route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: HISTORY_ROUTE_PATH,
    auth: 'required',
    resource: async (request) => {
      const method = (request.method || 'GET').toUpperCase()
      if (method !== 'GET' && method !== 'HEAD') {
        return json({ ok: false, error: { code: 'method-not-allowed' } }, 405)
      }
      try {
        const force = new URL(request.url).searchParams.get('refresh') === '1'
        return json(await historyFor(ctx, force), 200)
      } catch {
        return json({ ok: false, error: { code: 'server' }, days: [] }, 200)
      }
    },
  }), 'deepseek-pulse: 14-day history route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: UPDATE_ROUTE_PATH,
    auth: 'required',
    resource: async (request) => {
      const method = (request.method || 'GET').toUpperCase()
      if (method !== 'GET' && method !== 'HEAD') {
        return json({ ok: false, error: { code: 'method-not-allowed' } }, 405)
      }
      try {
        const force = new URL(request.url).searchParams.get('refresh') === '1'
        return json(await updateFor(ctx, force), 200)
      } catch {
        return json({ ok: false, error: { code: 'network' }, current: LOCAL_VERSION }, 200)
      }
    },
  }), 'deepseek-pulse: update check route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: WORKSPACE_ROUTE_PATH,
    auth: 'required',
    resource: async (request) => {
      const method = (request.method || 'GET').toUpperCase()
      if (method !== 'GET' && method !== 'HEAD') {
        return json({ ok: false, error: { code: 'method-not-allowed' } }, 405)
      }
      try {
        const force = new URL(request.url).searchParams.get('refresh') === '1'
        return json(await workspaceUsageFor(ctx, force), 200)
      } catch {
        return json({ ok: false, error: { code: 'server' }, workspaces: [], totalTokens: 0 }, 200)
      }
    },
  }), 'deepseek-pulse: workspace usage route')
}

function beijingDayStart(nowMs) {
  const shifted = nowMs + TZ_OFFSET_MS
  return Math.floor(shifted / 86400000) * 86400000 - TZ_OFFSET_MS
}

function beijingDateKey(nowMs) {
  return new Date(nowMs + TZ_OFFSET_MS).toISOString().slice(0, 10)
}

async function workspaceUsageFor(ctx, force = false) {
  const now = Date.now()
  const ttl = workspacePayload?.ok === true && workspacePayload.unavailable !== true
    ? WORKSPACE_CACHE_MS
    : WORKSPACE_RETRY_MS
  if (!force && workspaceInflight !== null) return workspaceInflight
  if (!force && workspacePayload !== null && now - workspaceAt < ttl) return workspacePayload
  const requestId = ++workspaceRequestSerial
  workspaceInflight = (async () => {
    const controller = ctx.get('sessionController')
    const query = ctx.get('sessionQuery')
    const registry = ctx.get('workspaceRegistry')
    try {
      if (typeof controller?.list !== 'function'
        || typeof query?.readSession !== 'function'
        || typeof registry?.list !== 'function') {
        const payload = {
          ok: true,
          unavailable: true,
          dayKey: beijingDateKey(now),
          workspaces: [],
          totalTokens: 0,
        }
        if (requestId === workspaceRequestSerial) {
          workspacePayload = payload
          workspaceAt = Date.now()
        }
        return payload
      }
      const dayStart = beijingDayStart(now)
      const dayKey = beijingDateKey(now)
      const workspaces = array(registry.list())
      const listed = await controller.list({}, AbortSignal.timeout(8000))
      const listedSessions = array(listed?.items)
      const workspaceFor = createWorkspaceResolver(workspaces, listedSessions)
      const sessions = listedSessions
        .filter(item => item !== null
          && typeof item === 'object'
          && typeof item.sessionId === 'string'
          && item.blank !== true)
        .sort((left, right) => (Number(right.updatedAt) || 0) - (Number(left.updatedAt) || 0))

      const buckets = new Map()
      for (let start = 0; start < sessions.length; start += WORKSPACE_READ_CONCURRENCY) {
        const batch = sessions.slice(start, start + WORKSPACE_READ_CONCURRENCY)
        await Promise.all(batch.map(async (summary) => {
          try {
            const snapshot = await query.readSession(summary.sessionId)
            const inherited = Number(snapshot?.inheritedEventCount) || 0
            let tokens = 0
            let title = ''
            let descriptorLabel = ''
            let lastActiveAt = 0
            for (const event of array(snapshot?.events)) {
              if ((Number(event.seq) || 0) < inherited) continue
              const eventTime = Number(event.time)
              if (Number.isFinite(eventTime) && eventTime >= dayStart && eventTime > lastActiveAt) {
                lastActiveAt = eventTime
              }
              if (event?.type === 'session/title') {
                const value = typeof event.data?.title === 'string' ? event.data.title.trim() : ''
                if (value !== '') title = value
                continue
              }
              if (event?.type === 'subagent/descriptor') {
                const value = typeof event.data?.label === 'string' ? event.data.label.trim() : ''
                if (value !== '') descriptorLabel = value
                continue
              }
              if (event?.type !== 'assistant/message') continue
              if ((Number(event.time) || 0) < dayStart) continue
              const usage = event.data?.usage
              let total = Number(usage?.totalTokens)
              if (!Number.isFinite(total)) {
                total = (Number(usage?.inputTokens) || 0) + (Number(usage?.outputTokens) || 0)
              }
              if (Number.isFinite(total) && total > 0) tokens += total
            }
            if (tokens <= 0) return
            const workspace = workspaceFor(summary)
            const key = workspace?.id ?? `cwd:${summary.cwd ?? ''}`
            const current = buckets.get(key) ?? {
              id: workspace?.id ?? key,
              title: workspace?.title ?? pathTail(summary.cwd) ?? 'Workspace',
              tokens: 0,
              sessions: new Map(),
            }
            current.tokens += tokens
            const sessionTitle = summary.origin === 'subagent'
              ? (descriptorLabel || title)
              : (title || descriptorLabel)
            const session = current.sessions.get(summary.sessionId) ?? {
              id: summary.sessionId,
              title: sessionTitle || summary.sessionId,
              tokens: 0,
              lastActiveAt,
            }
            session.tokens += tokens
            current.sessions.set(summary.sessionId, session)
            buckets.set(key, current)
          } catch {
            // A single unreadable session must not hide the rest.
          }
        }))
      }

      const result = [...buckets.values()]
        .filter(item => item.tokens > 0)
        .sort((left, right) => right.tokens - left.tokens)
        .map(item => ({
          id: item.id,
          title: item.title,
          tokens: item.tokens,
          sessions: [...item.sessions.values()].sort((left, right) => right.tokens - left.tokens),
        }))
      const payload = {
        ok: true,
        dayKey,
        workspaces: result,
        totalTokens: result.reduce((sum, item) => sum + item.tokens, 0),
      }
      if (requestId === workspaceRequestSerial) {
        workspacePayload = payload
        workspaceAt = Date.now()
      }
      return payload
    } catch {
      const payload = {
        ok: false,
        error: { code: 'server' },
        dayKey: beijingDateKey(now),
        workspaces: [],
        totalTokens: 0,
      }
      if (requestId === workspaceRequestSerial) {
        workspacePayload = payload
        workspaceAt = Date.now()
      }
      return payload
    }
  })().finally(() => {
    if (requestId === workspaceRequestSerial) workspaceInflight = null
  })
  return workspaceInflight
}

async function updateFor(ctx, force = false) {
  const now = Date.now()
  const ttl = updatePayload?.ok ? UPDATE_CACHE_MS : UPDATE_RETRY_MS
  if (!force && updatePayload !== null && now - updateAt < ttl) return updatePayload
  if (updateInflight !== null) return updateInflight
  updateInflight = (async () => {
    try {
      const response = await fetch(UPDATE_SOURCE_URL, {
        headers: { accept: 'application/json', 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) throw new Error(`update source ${response.status}`)
      const remote = await response.json()
      const latest = typeof remote?.version === 'string' ? remote.version.trim() : ''
      if (!/^\d+\.\d+\.\d+/.test(latest)) throw new Error('invalid remote version')
      const installKind = await installKindFor(ctx)
      updatePayload = {
        ok: true,
        current: LOCAL_VERSION,
        latest,
        updateAvailable: compareVersions(latest, LOCAL_VERSION) > 0,
        installKind,
        url: `${UPDATE_PAGE_URL}/releases/tag/v${latest}`,
      }
      updateAt = Date.now()
      return updatePayload
    } catch {
      updatePayload = {
        ok: false,
        error: { code: 'network' },
        current: LOCAL_VERSION,
      }
      updateAt = Date.now()
      return updatePayload
    } finally {
      updateInflight = null
    }
  })()
  return updateInflight
}

async function installKindFor(ctx) {
  try {
    const manager = ctx.get('pluginManager')
    if (typeof manager?.listBundles !== 'function') return 'unknown'
    const bundles = array(await manager.listBundles())
    const own = bundles.find(bundle => bundle?.name === LOCAL_PACKAGE.name)
    if (own === undefined) return 'unknown'
    const source = String(own.source ?? '')
    if (source.startsWith('link:') || source.startsWith('file:')) return 'local'
    if (own.update === 'registry' || own.update === 'git') return own.update
    if (source.startsWith('github:') || source.startsWith('https://') || source.startsWith('http://')) return 'git'
  } catch {
    // Install source is cosmetic; an unavailable manager must not break the check.
  }
  return 'unknown'
}

function compareVersions(left, right) {
  const a = String(left).replace(/^v/i, '').split(/[.-]/)
  const b = String(right).replace(/^v/i, '').split(/[.-]/)
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const av = Number.parseInt(a[index], 10) || 0
    const bv = Number.parseInt(b[index], 10) || 0
    if (av !== bv) return av - bv
  }
  return 0
}

async function consumeAccountUpdates(account, signal) {
  try {
    for await (const update of account.watch(signal)) {
      void update
      invalidate()
    }
  } catch {
    // The subscription ends with the effect or the account provider.
  }
}

function invalidate() {
  cacheGeneration += 1
  cachedPayload = null
  cachedAt = 0
  cachedTtl = 0
  lastGood = null
  lastGoodAt = 0
  historyPayload = null
  historyAt = 0
  historyTtl = 0
  inflight = null
  historyInflight = null
}

async function stateFor(ctx, force = false) {
  const now = Date.now()
  if (!force && inflight !== null) return inflight
  if (!force && cachedPayload !== null && now - cachedAt < cachedTtl) return cachedPayload
  const generation = cacheGeneration
  const requestId = ++stateRequestSerial
  inflight = build(ctx, generation)
    .then((payload) => {
      const versioned = { ...payload, accountVersion: generation }
      if (requestId === stateRequestSerial && generation === cacheGeneration) {
        cachedPayload = versioned
        cachedAt = Date.now()
        cachedTtl = payload.ok ? SUCCESS_CACHE_MS : FAILURE_CACHE_MS
      }
      return versioned
    })
    .finally(() => {
      if (requestId === stateRequestSerial) inflight = null
    })
  return inflight
}

async function platformSession(ctx) {
  const account = ctx.get('deepseekAccount')
  if (account === undefined || typeof account.getPlatformSession !== 'function') {
    return { error: 'account-unavailable' }
  }
  try {
    const session = await account.getPlatformSession()
    if (session === null || session === undefined) return { error: 'signed-out' }
    return { session }
  } catch {
    return { error: 'account-unavailable' }
  }
}

async function build(ctx, generation) {
  const { session, error } = await platformSession(ctx)
  if (error !== undefined) return failure(error, generation)

  try {
    const data = await readPlatform(session)
    if (generation === cacheGeneration) {
      lastGood = data
      lastGoodAt = Date.now()
    }
    return { ok: true, data, updatedAt: Date.now() }
  } catch (error) {
    const code = error instanceof PlatformError ? error.code : 'server'
    return failure(code, generation)
  }
}

function staleData() {
  if (lastGood === null) return null
  if (Date.now() - lastGoodAt > STALE_MAX_MS) {
    lastGood = null
    lastGoodAt = 0
    return null
  }
  return lastGood
}

function failure(code, generation = cacheGeneration) {
  if (generation !== cacheGeneration) {
    return { ok: false, error: { code }, stale: null, updatedAt: null }
  }
  return {
    ok: false,
    error: { code },
    stale: staleData(),
    updatedAt: lastGood === null ? null : lastGoodAt,
  }
}

async function historyFor(ctx, force = false) {
  const now = Date.now()
  if (!force && historyInflight !== null) return historyInflight
  if (!force && historyPayload !== null && now - historyAt < historyTtl) return historyPayload
  const generation = cacheGeneration
  const requestId = ++historyRequestSerial
  historyInflight = buildHistory(ctx)
    .then((payload) => {
      if (requestId === historyRequestSerial && generation === cacheGeneration) {
        historyPayload = payload
        historyAt = Date.now()
        historyTtl = payload.ok && payload.partial !== true ? HISTORY_CACHE_MS : HISTORY_RETRY_MS
      }
      return payload
    })
    .finally(() => {
      if (requestId === historyRequestSerial) historyInflight = null
    })
  return historyInflight
}

async function buildHistory(ctx) {
  const { session, error } = await platformSession(ctx)
  if (error !== undefined) {
    return { ok: false, error: { code: error }, days: [] }
  }
  const headers = platformHeaders(session)
  const todayStartMs = beijingDayStartMs(Date.now())
  const slots = []
  for (let offset = HISTORY_DAYS - 1; offset >= 0; offset -= 1) {
    const startMs = todayStartMs - offset * 24 * 60 * 60 * 1000
    slots.push({
      start: new Date(startMs),
      end: new Date(startMs + 24 * 60 * 60 * 1000),
      key: beijingDayKey(startMs),
    })
  }

  const results = await Promise.allSettled(slots.map(slot => callPlatform(
    session.origin,
    '/api/v0/usage/by_api_key/amount',
    usageQuery(slot.start, slot.end),
    headers,
  )))
  const rejected = results.filter(result => result.status === 'rejected')
  if (rejected.length === results.length) {
    const reason = rejected[0]?.reason
    const code = reason instanceof PlatformError ? reason.code : 'network'
    return { ok: false, error: { code }, days: [] }
  }

  const failedDays = rejected.length
  const days = slots.map((slot, index) => {
    const hourlyTokens = new Array(24).fill(0)
    let tokens = 0
    const result = results[index]
    if (result.status === 'fulfilled') {
      for (const series of array(result.value?.series)) {
        for (const bucket of array(series?.buckets)) {
          const ms = Number(bucket?.time) * 1000
          if (!Number.isFinite(ms) || beijingDayKey(ms) !== slot.key) continue
          const hour = beijingHour(ms)
          if (!(hour >= 0 && hour <= 23)) continue
          const usage = bucket?.usage ?? {}
          const value = count(usage.PROMPT_CACHE_HIT_TOKEN)
            + count(usage.PROMPT_CACHE_MISS_TOKEN)
            + count(usage.RESPONSE_TOKEN)
          hourlyTokens[hour] += value
          tokens += value
        }
      }
    }
    return {
      dayKey: slot.key,
      tokens,
      cost: 0,
      hourlyTokens,
      failed: result.status === 'rejected',
    }
  })

  // Daily cost is optional: a failed cost read keeps zero-cost tiles.
  let costError = null
  try {
    const costPayload = await callPlatform(
      session.origin,
      '/api/v0/usage/by_api_key/cost',
      usageQuery(slots[0].start, slots[slots.length - 1].end),
      headers,
    )
    const currency = costCurrency(costPayload)
    const byDay = new Map(days.map(day => [day.dayKey, day]))
    for (const entry of array(costPayload?.data)) {
      if (entry?.currency !== currency) continue
      for (const series of array(entry.series)) {
        for (const bucket of array(series?.buckets)) {
          const ms = Number(bucket?.time) * 1000
          if (!Number.isFinite(ms)) continue
          const day = byDay.get(beijingDayKey(ms))
          if (day === undefined) continue
          day.cost += decimal(bucket?.cost)
        }
      }
    }
  } catch (error) {
    costError = error instanceof PlatformError ? error.code : 'network'
    // Keep the heatmap usable when only the cost endpoint is unavailable.
  }
  for (const day of days) day.cost = round6(day.cost)
  const partialError = failedDays > 0
    ? (rejected[0].reason instanceof PlatformError ? rejected[0].reason.code : 'network')
    : costError
  return {
    ok: true,
    days,
    partial: partialError !== null,
    partialError,
    costUnavailable: costError !== null,
    updatedAt: Date.now(),
  }
}

function usageQuery(start, end) {
  return [
    `start=${Math.floor(start.getTime() / 1000)}`,
    `end=${Math.floor(end.getTime() / 1000)}`,
    `tz=${TZ_OFFSET_SECONDS}`,
  ].join('&')
}

function costCurrency(payload) {
  const currencies = array(payload?.data)
    .map(entry => entry?.currency)
    .filter(value => typeof value === 'string' && value !== '')
  if (currencies.includes('CNY')) return 'CNY'
  return currencies[0] ?? 'CNY'
}

async function readPlatform(session) {
  const headers = platformHeaders(session)
  const now = new Date()
  const startOfToday = new Date(beijingDayStartMs(now.getTime()))
  const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000)
  const query = [
    `start=${Math.floor(startOfToday.getTime() / 1000)}`,
    `end=${Math.floor(startOfTomorrow.getTime() / 1000)}`,
    `tz=${TZ_OFFSET_SECONDS}`,
  ].join('&')

  const [summary, amount, cost] = await Promise.all([
    callPlatform(session.origin, '/api/v0/users/get_user_summary', '', headers),
    callPlatform(session.origin, '/api/v0/usage/by_api_key/amount', query, headers),
    callPlatform(session.origin, '/api/v0/usage/by_api_key/cost', query, headers),
  ])
  return {
    ...aggregate(summary, amount, cost, now),
    usageUrl: new URL('/usage', session.origin).toString(),
  }
}

function platformHeaders(session) {
  const locale = 'zh_CN'
  return {
    ...(session.requestHeaders ?? {}),
    'x-dsh-auth-token': session.token,
    'x-client-bundle-id': '',
    'x-client-platform': process.platform === 'darwin'
      ? 'desktop-mac'
      : process.platform === 'win32' ? 'desktop-win' : 'web',
    'x-client-version': PLATFORM_CLIENT_VERSION,
    'x-client-locale': locale,
    'x-client-timezone-offset': String(TZ_OFFSET_SECONDS),
    'User-Agent': USER_AGENT,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.7',
    'Referer': 'https://platform.deepseek.com/usage',
  }
}

async function callPlatform(origin, path, query, headers) {
  const url = new URL(path, origin)
  if (query !== '') url.search = query
  let response
  try {
    response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      redirect: 'error',
    })
  } catch {
    throw new PlatformError('network')
  }
  if (response.status === 401 || response.status === 403) throw new PlatformError('unauthorized')
  if (response.status === 429) throw new PlatformError('rate-limited')
  if (!response.ok) throw new PlatformError('server')

  let body
  try {
    body = await response.json()
  } catch {
    throw new PlatformError('invalid-response')
  }
  if (body === null || typeof body !== 'object') throw new PlatformError('invalid-response')
  if (body.code !== 0) {
    if (body.code === 40002 || body.code === 40003) throw new PlatformError('unauthorized')
    throw new PlatformError('server')
  }
  const box = body.data
  if (box === null || typeof box !== 'object' || box.biz_code !== 0) {
    if (box && (box.biz_code === 40002 || box.biz_code === 40003)) throw new PlatformError('unauthorized')
    throw new PlatformError('server')
  }
  if (box.biz_data === null || box.biz_data === undefined) {
    throw new PlatformError('invalid-response')
  }
  return box.biz_data
}

function aggregate(summary, amount, cost, now) {
  const currency = pickCurrency(summary, cost)
  const toppedUp = walletBalance(summary?.normal_wallets, currency)
  const granted = walletBalance(summary?.bonus_wallets, currency)
  const lifetimeCost = totalCost(summary?.total_costs, currency)
  const todayKey = beijingDayKey(now.getTime())

  const hourlyTokens = new Array(24).fill(0)
  const hourlyCosts = new Array(24).fill(0)
  const today = {
    tokens: 0,
    requests: 0,
    cost: 0,
    cacheHitTokens: 0,
    cacheMissTokens: 0,
    cacheHitRate: null,
  }

  const modelHourly = new Map()
  for (const series of array(amount?.series)) {
    const model = typeof series?.model === 'string' && series.model !== '' ? series.model : 'unknown'
    let modelValues = modelHourly.get(model)
    if (modelValues === undefined) {
      modelValues = new Array(24).fill(0)
      modelHourly.set(model, modelValues)
    }
    for (const bucket of array(series?.buckets)) {
      const ms = Number(bucket?.time) * 1000
      if (!Number.isFinite(ms) || beijingDayKey(ms) !== todayKey) continue
      const hour = beijingHour(ms)
      if (!(hour >= 0 && hour <= 23)) continue
      const usage = bucket?.usage ?? {}
      const cacheHit = count(usage.PROMPT_CACHE_HIT_TOKEN)
      const cacheMiss = count(usage.PROMPT_CACHE_MISS_TOKEN)
      const tokens = cacheHit + cacheMiss + count(usage.RESPONSE_TOKEN)
      today.tokens += tokens
      today.requests += count(usage.REQUEST)
      today.cacheHitTokens += cacheHit
      today.cacheMissTokens += cacheMiss
      hourlyTokens[hour] += tokens
      modelValues[hour] += tokens
    }
  }

  for (const entry of array(cost?.data)) {
    if (entry?.currency !== currency) continue
    for (const series of array(entry.series)) {
      for (const bucket of array(series?.buckets)) {
        const ms = Number(bucket?.time) * 1000
        if (!Number.isFinite(ms) || beijingDayKey(ms) !== todayKey) continue
        const hour = beijingHour(ms)
        if (!(hour >= 0 && hour <= 23)) continue
        const value = decimal(bucket?.cost)
        today.cost += value
        hourlyCosts[hour] += value
      }
    }
  }

  const inputTokens = today.cacheHitTokens + today.cacheMissTokens
  today.cacheHitRate = inputTokens > 0 ? today.cacheHitTokens / inputTokens : null
  today.tokens = Math.round(today.tokens)
  today.cost = round6(today.cost)

  return {
    currency,
    dayKey: todayKey,
    balance: round6(toppedUp + granted),
    toppedUp: round6(toppedUp),
    granted: round6(granted),
    lifetimeCost: lifetimeCost === null ? null : round6(lifetimeCost),
    today,
    hourlyTokens,
    hourlyModels: [...modelHourly.entries()]
      .map(([model, values]) => ({ model, hourlyTokens: values }))
      .sort((a, b) => sum(a.hourlyTokens) - sum(b.hourlyTokens) || a.model.localeCompare(b.model)),
    hourlyCosts: hourlyCosts.map(round6),
    updatedAt: Date.now(),
  }
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0)
}

function beijingParts(ms) {
  const shifted = new Date(ms + TZ_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
  }
}

function beijingDayKey(ms) {
  const parts = beijingParts(ms)
  const month = String(parts.month).padStart(2, '0')
  const day = String(parts.day).padStart(2, '0')
  return `${parts.year}-${month}-${day}`
}

function beijingHour(ms) {
  return beijingParts(ms).hour
}

function beijingDayStartMs(ms) {
  const parts = beijingParts(ms)
  return Date.UTC(parts.year, parts.month - 1, parts.day) - TZ_OFFSET_MS
}

function pickCurrency(summary, cost) {
  const currencies = [
    ...array(summary?.normal_wallets).map(wallet => wallet?.currency),
    ...array(summary?.bonus_wallets).map(wallet => wallet?.currency),
    ...array(cost?.data).map(entry => entry?.currency),
  ].filter((value) => typeof value === 'string' && value !== '')
  if (currencies.includes('CNY')) return 'CNY'
  return currencies[0] ?? 'CNY'
}

function walletBalance(wallets, currency) {
  return array(wallets)
    .filter(wallet => wallet?.currency === currency)
    .reduce((sum, wallet) => sum + decimal(wallet?.balance), 0)
}

function totalCost(totals, currency) {
  const entry = array(totals).find(item => item?.currency === currency)
  if (entry === undefined) return null
  const value = Number.parseFloat(entry.amount)
  return Number.isFinite(value) ? value : null
}

function array(value) {
  return Array.isArray(value) ? value : []
}

function count(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0
}

function decimal(value) {
  const number = Number.parseFloat(value)
  return Number.isFinite(number) ? number : 0
}

function round6(value) {
  return Math.round(value * 1e6) / 1e6
}

function json(value, status) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}
