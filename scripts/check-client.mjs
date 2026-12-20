import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(resolve(root, 'client.js'), 'utf8')
const marker = '    // ---------------------------------------------------------------- plugin'
const injected = source.replace(
  marker,
  '    globalThis.__dshPulseClientCheck = { formatTokens, formatCompactMoney, preciseCountdown, compactRemainingText, httpErrorCode, WorkspaceUsage }\n'
  + marker,
)

let definition
let hookSlots = []
let hookIndex = 0
const React = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children }
  },
  useState(initial) {
    const index = hookIndex
    hookIndex += 1
    if (!(index in hookSlots)) {
      hookSlots[index] = typeof initial === 'function' ? initial() : initial
    }
    const update = (next) => {
      hookSlots[index] = typeof next === 'function' ? next(hookSlots[index]) : next
    }
    return [hookSlots[index], update]
  },
}
const window = {
  __ModuleLoader__: {
    load(value) { definition = value },
  },
}
new Function('window', 'require', 'globalThis', injected)(
  window,
  (id) => {
    if (id === 'react') return React
    throw new Error(`unexpected require: ${id}`)
  },
  globalThis,
)
definition.factory((id) => {
  if (id === 'react') return React
  throw new Error(`unexpected require: ${id}`)
})
const client = globalThis.__dshPulseClientCheck

assert.equal(client.formatTokens(999_949), '999.9K')
assert.equal(client.formatTokens(999_950), '1.0M')
assert.equal(client.formatTokens(999_949_999), '999.9M')
assert.equal(client.formatTokens(999_950_000), '1.00B')
assert.equal(client.formatTokens(999_950_000_000), '1.00T')
assert.equal(client.formatCompactMoney(999_950, '¥'), '¥1.00M')
assert.equal(client.formatCompactMoney(999_950_000, '¥'), '¥1.00B')
assert.equal(client.formatCompactMoney(1e12, '¥'), '¥1.00T')

const zh = {
  relDayUnit: '天',
  relHourUnit: '小时',
  relMinuteUnit: '分钟',
  relSecondUnit: '秒',
}
const t = (key) => zh[key]
assert.equal(client.compactRemainingText(90061000, t), '1天 1小时')
assert.equal(client.preciseCountdown(90061000, t), '1天 01:01:01')

assert.equal(client.httpErrorCode({ status: 401 }), 'unauthorized')
assert.equal(client.httpErrorCode({ status: 403 }), 'forbidden')
assert.equal(client.httpErrorCode({ status: 429 }), 'rate-limited')
assert.equal(client.httpErrorCode({ status: 500 }), 'server')
assert.equal(client.httpErrorCode({ status: 404 }), 'plugin-unavailable')

function walk(node, result = []) {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, result)
  } else if (node !== null && typeof node === 'object') {
    result.push(node)
    walk(node.children, result)
  }
  return result
}

function renderUsage(usage, fresh = true) {
  if (fresh) hookSlots = []
  hookIndex = 0
  return client.WorkspaceUsage({ t: (key) => key, usage })
}

const usage = {
  workspaces: [
    {
      id: 'ws-one',
      title: 'Workspace One',
      tokens: 100_000_000,
      sessions: [
        { id: 'session-a', title: 'Session A', tokens: 60_000_000, lastActiveAt: 100 },
        { id: 'session-b', title: 'Session B', tokens: 40_000_000, lastActiveAt: 200 },
      ],
    },
    {
      id: 'ws-two',
      title: 'Workspace Two',
      tokens: 30_000_000,
      sessions: [
        { id: 'session-c', title: 'Session C', tokens: 30_000_000, lastActiveAt: 150 },
      ],
    },
  ],
}
const usageTree = renderUsage(usage)
function textOf(node) {
  if (typeof node === 'string') return node
  if (Array.isArray(node)) return node.map(textOf).join(' ')
  if (node !== null && typeof node === 'object') return textOf(node.children)
  return ''
}
const cards = walk(usageTree).filter(node => node.props?.className === 'dsh-pulse-session-card')
assert.equal(cards.length, 3, 'today-active sessions are listed across workspaces')
assert.deepEqual(cards.map(card => textOf(card).trim()), [
  'Session A 60.0M tok',
  'Session B 40.0M tok',
  'Session C 30.0M tok',
])
assert.equal(textOf(usageTree).includes('Workspace One'), false)
assert.equal(textOf(usageTree).includes('Workspace Two'), false)
const scroll = walk(usageTree).find(node => node.props?.className === 'dsh-pulse-session-scroll')
assert.ok(scroll)
assert.equal(scroll.props.style.overflowY, 'auto')
assert.equal(scroll.props.style.maxHeight, 'calc(4.185em + 50px)')
assert.equal(scroll.props.tabIndex, undefined)
assert.equal(scroll.props['data-no-drag'], true)

const manySessions = {
  workspaces: [{
    id: 'ws-many',
    title: 'Workspace Many',
    tokens: 280_000_000,
    sessions: Array.from({ length: 7 }, (_, index) => ({
      id: `many-${index}`,
      title: `Many ${index}`,
      tokens: 70_000_000 - index * 5_000_000,
    })),
  }],
}
const manyTree = renderUsage(manySessions)
const manyScroll = walk(manyTree).find(node => node.props?.className === 'dsh-pulse-session-scroll')
assert.ok(manyScroll)
assert.equal(manyScroll.props.style.overflowY, 'auto')
assert.equal(manyScroll.props.style.maxHeight, 'calc(4.185em + 50px)')
assert.equal(manyScroll.props.tabIndex, 0)
assert.equal(walk(manyTree).filter(node => node.props?.className === 'dsh-pulse-session-card').length, 7)

const legacyTree = renderUsage({ workspaces: [{ id: 'ws', title: 'Workspace', tokens: 10 }] })
const legacyCards = walk(legacyTree).filter(node => node.props?.className === 'dsh-pulse-session-card')
assert.equal(legacyCards.length, 1)
assert.equal(textOf(legacyCards[0]).trim(), 'Workspace 10 tok')

console.log('client checks ok')
