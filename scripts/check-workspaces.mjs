import assert from 'node:assert/strict'
import { apply } from '../index.js'
import { createWorkspaceResolver } from '../workspace-usage.js'

function eventsFor(tokens) {
  return [{
    type: 'assistant/message',
    seq: 0,
    time: now,
    data: { usage: { totalTokens: tokens } },
  }]
}

async function workspacesFor({ workspaces, sessions, eventTokens, eventLogs }) {
  const routes = new Map()
  const ctx = {
    get(service) {
      if (service === 'workspaceRegistry') return { list: () => workspaces }
      if (service === 'sessionController') return { list: async () => ({ items: sessions }) }
      if (service === 'sessionQuery') {
        return {
          readSession: async (sessionId) => ({
            inheritedEventCount: 0,
            events: eventLogs?.[sessionId]
              ?? eventsFor(eventTokens[sessionId] ?? 0).filter(() => eventTokens[sessionId] !== undefined),
          }),
        }
      }
      return undefined
    },
    effect(effect) { effect() },
    webServer: {
      register(route) {
        routes.set(route.path, route)
        return () => {}
      },
    },
    connection: { requestRejection: () => undefined },
  }

  apply(ctx)
  const handler = routes.get('/dsh-pulse/workspaces')?.resource
  assert.equal(typeof handler, 'function', 'workspace route is registered')

  const response = await handler(new Request('http://localhost/dsh-pulse/workspaces?refresh=1', {
    headers: { host: 'localhost' },
  }))
  assert.equal(response.status, 200)
  return response.json()
}

const now = Date.now()
const aiWorkspace = {
  id: 'ws-ai',
  title: '不是古法学习',
  path: '/tmp/work/AI',
  sessionIds: ['session-main'],
}

// Subagents and nested subagents belong to their parent's workspace, not to a
// second row named after the cwd basename.
{
  const body = await workspacesFor({
    workspaces: [aiWorkspace],
    sessions: [
      { sessionId: 'session-main', cwd: '/tmp/work/AI', updatedAt: now },
      { sessionId: 'subagent-1', cwd: '/tmp/work/AI', parentSessionId: 'session-main', origin: 'subagent', updatedAt: now },
      { sessionId: 'subagent-2', cwd: '/tmp/work/AI/sub', parentSessionId: 'subagent-1', origin: 'subagent', updatedAt: now },
    ],
    eventTokens: {
      'session-main': 7000,
      'subagent-1': 4000,
      'subagent-2': 500,
    },
  })
  assert.deepEqual(body.workspaces, [
    {
      id: 'ws-ai',
      title: '不是古法学习',
      tokens: 11500,
      sessions: [
        { id: 'session-main', title: 'session-main', tokens: 7000, lastActiveAt: now },
        { id: 'subagent-1', title: 'subagent-1', tokens: 4000, lastActiveAt: now },
        { id: 'subagent-2', title: 'subagent-2', tokens: 500, lastActiveAt: now },
      ],
    },
  ])
  assert.equal(body.totalTokens, 11500)
}

// Session segments carry the latest session title, or the subagent label.
{
  const body = await workspacesFor({
    workspaces: [aiWorkspace],
    sessions: [
      { sessionId: 'session-title', cwd: '/tmp/work/AI', updatedAt: now },
      {
        sessionId: 'subagent-label',
        cwd: '/tmp/work/AI',
        parentSessionId: 'session-title',
        origin: 'subagent',
        updatedAt: now,
      },
    ],
    eventLogs: {
      'session-title': [
        { type: 'session/title', seq: 0, time: now, data: { title: '旧标题' } },
        { type: 'session/title', seq: 1, time: now + 1, data: { title: '新的会话标题' } },
        { type: 'assistant/message', seq: 2, time: now, data: { usage: { totalTokens: 10 } } },
      ],
      'subagent-label': [
        { type: 'assistant/message', seq: 0, time: now, data: { usage: { totalTokens: 5 } } },
        { type: 'subagent/descriptor', seq: 1, time: now, data: { label: '编码子任务' } },
      ],
    },
  })
  assert.deepEqual(body.workspaces[0].sessions, [
    { id: 'session-title', title: '新的会话标题', tokens: 10, lastActiveAt: now + 1 },
    { id: 'subagent-label', title: '编码子任务', tokens: 5, lastActiveAt: now },
  ])
}

// A derived session inherits the parent's workspace even when its cwd differs.
{
  const body = await workspacesFor({
    workspaces: [
      { id: 'ws-a', title: 'Workspace A', path: '/tmp/work/A', sessionIds: ['session-a'] },
      { id: 'ws-b', title: 'Workspace B', path: '/tmp/work/B', sessionIds: [] },
    ],
    sessions: [
      { sessionId: 'session-a', cwd: '/tmp/work/A', updatedAt: now },
      { sessionId: 'subagent', cwd: '/tmp/work/B', parentSessionId: 'session-a', origin: 'subagent', updatedAt: now },
    ],
    eventTokens: { 'session-a': 100, subagent: 50 },
  })
  assert.deepEqual(body.workspaces, [
    {
      id: 'ws-a',
      title: 'Workspace A',
      tokens: 150,
      sessions: [
        { id: 'session-a', title: 'session-a', tokens: 100, lastActiveAt: now },
        { id: 'subagent', title: 'subagent', tokens: 50, lastActiveAt: now },
      ],
    },
  ])
}

// A missing parent row still resolves through the parent id in sessionIds.
{
  const body = await workspacesFor({
    workspaces: [aiWorkspace],
    sessions: [
      { sessionId: 'subagent', cwd: '/tmp/work/AI/sub', parentSessionId: 'session-main', origin: 'subagent', updatedAt: now },
    ],
    eventTokens: { subagent: 42 },
  })
  assert.deepEqual(body.workspaces, [
    {
      id: 'ws-ai',
      title: '不是古法学习',
      tokens: 42,
      sessions: [{ id: 'subagent', title: 'subagent', tokens: 42, lastActiveAt: now }],
    },
  ])
}

// An unattached session whose cwd matches a workspace path joins that workspace.
{
  const body = await workspacesFor({
    workspaces: [aiWorkspace],
    sessions: [
      { sessionId: 'orphan', cwd: '/tmp/work/AI/', updatedAt: now },
    ],
    eventTokens: { orphan: 24 },
  })
  assert.deepEqual(body.workspaces, [
    {
      id: 'ws-ai',
      title: '不是古法学习',
      tokens: 24,
      sessions: [{ id: 'orphan', title: 'orphan', tokens: 24, lastActiveAt: now }],
    },
  ])
}

// Sessions outside every known workspace keep the cwd fallback row.
{
  const body = await workspacesFor({
    workspaces: [aiWorkspace],
    sessions: [
      { sessionId: 'other', cwd: '/tmp/work/other', updatedAt: now },
    ],
    eventTokens: { other: 30 },
  })
  assert.deepEqual(body.workspaces, [
    {
      id: 'cwd:/tmp/work/other',
      title: 'other',
      tokens: 30,
      sessions: [{ id: 'other', title: 'other', tokens: 30, lastActiveAt: now }],
    },
  ])
}

// A session whose last prompt was yesterday still counts when it emits tokens today.
{
  const body = await workspacesFor({
    workspaces: [aiWorkspace],
    sessions: [
      {
        sessionId: 'long-running',
        cwd: '/tmp/work/AI',
        updatedAt: now - 2 * 86400000,
        running: true,
      },
    ],
    eventTokens: { 'long-running': 77 },
  })
  assert.deepEqual(body.workspaces, [
    {
      id: 'ws-ai',
      title: '不是古法学习',
      tokens: 77,
      sessions: [{ id: 'long-running', title: 'long-running', tokens: 77, lastActiveAt: now }],
    },
  ])
}

// Every session is read, not only the 60 most recently updated ones.
{
  const sessions = []
  const eventTokens = {}
  for (let index = 0; index < 75; index += 1) {
    const sessionId = `bulk-${index}`
    sessions.push({ sessionId, cwd: '/tmp/work/AI', updatedAt: now })
    eventTokens[sessionId] = 1
  }
  const body = await workspacesFor({
    workspaces: [aiWorkspace],
    sessions,
    eventTokens,
  })
  assert.equal(body.totalTokens, 75)
  assert.equal(body.workspaces.length, 1)
  assert.equal(body.workspaces[0].tokens, 75)
  assert.equal(body.workspaces[0].sessions.length, 75)
  assert.equal(body.workspaces[0].sessions.every(session => session.tokens === 1), true)
}

// A first request before optional Host services are ready must not latch unavailable.
{
  const services = new Map()
  const routes = new Map()
  const ctx = {
    get(service) { return services.get(service) },
    effect(effect) { effect() },
    webServer: {
      register(route) {
        routes.set(route.path, route)
        return () => {}
      },
    },
    connection: { requestRejection: () => undefined },
  }
  apply(ctx)
  const handler = routes.get('/dsh-pulse/workspaces')?.resource
  const request = () => new Request('http://localhost/dsh-pulse/workspaces?refresh=1', {
    headers: { host: 'localhost' },
  })
  const first = await (await handler(request())).json()
  assert.equal(first.unavailable, true)
  services.set('workspaceRegistry', { list: () => [] })
  services.set('sessionController', { list: async () => ({ items: [] }) })
  services.set('sessionQuery', { readSession: async () => ({ events: [] }) })
  const second = await (await handler(request())).json()
  assert.equal(second.unavailable, undefined)
  assert.deepEqual(second.workspaces, [])
}

// Path normalization must not strip meaningful leading or trailing whitespace.
{
  const workspace = { id: 'ws-space', title: 'space', path: '/tmp/work/AI ', sessionIds: [] }
  const resolve = createWorkspaceResolver(
    [workspace],
    [
      { sessionId: 'exact-space', cwd: '/tmp/work/AI ' },
      { sessionId: 'plain', cwd: '/tmp/work/AI' },
    ],
  )
  assert.equal(resolve({ sessionId: 'exact-space', cwd: '/tmp/work/AI ' })?.id, 'ws-space')
  assert.equal(resolve({ sessionId: 'plain', cwd: '/tmp/work/AI' }), undefined)
}

console.log('workspace usage checks ok')
