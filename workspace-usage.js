/**
 * Resolve which registered workspace owns a session.
 *
 * Workspace.sessionIds only lists directly attached sessions. Subagents and
 * other derived sessions carry parentSessionId instead, so falling back to the
 * cwd basename would split one workspace into several rows. Walk the session
 * lineage first and only use the directory as a fallback.
 */
export function createWorkspaceResolver(workspaces, sessions) {
  const bySession = new Map()
  const byPath = new Map()

  for (const workspace of Array.isArray(workspaces) ? workspaces : []) {
    if (workspace === null || typeof workspace !== 'object') continue
    const id = workspace.id === undefined || workspace.id === null ? '' : String(workspace.id)
    if (id === '') continue
    const title = typeof workspace.title === 'string' && workspace.title.trim() !== ''
      ? workspace.title.trim()
      : pathTail(workspace.path)
    const entry = { id, title }
    const path = pathKey(workspace.path)
    if (path !== undefined && !byPath.has(path)) byPath.set(path, entry)
    for (const sessionId of Array.isArray(workspace.sessionIds) ? workspace.sessionIds : []) {
      if (sessionId === undefined || sessionId === null) continue
      bySession.set(String(sessionId), entry)
    }
  }

  const summaryById = new Map()
  for (const summary of Array.isArray(sessions) ? sessions : []) {
    if (summary === null || typeof summary !== 'object' || typeof summary.sessionId !== 'string') continue
    summaryById.set(summary.sessionId, summary)
  }

  const resolved = new Map()

  return function resolveWorkspace(summary) {
    if (summary === null || typeof summary !== 'object') return undefined
    const rootId = typeof summary.sessionId === 'string' ? summary.sessionId : undefined
    if (rootId !== undefined && resolved.has(rootId)) return resolved.get(rootId)

    const lineage = []
    const seen = new Set()
    let current = summary
    while (current !== null && typeof current === 'object') {
      const sessionId = typeof current.sessionId === 'string' ? current.sessionId : undefined
      if (sessionId !== undefined) {
        if (seen.has(sessionId)) break
        seen.add(sessionId)
      }
      lineage.push(current)
      const parentId = typeof current.parentSessionId === 'string' ? current.parentSessionId : undefined
      if (parentId === undefined) break
      if (seen.has(parentId)) break
      current = summaryById.get(parentId) ?? { sessionId: parentId }
    }

    let workspace
    for (const member of lineage) {
      const sessionId = typeof member.sessionId === 'string' ? member.sessionId : undefined
      if (sessionId !== undefined && bySession.has(sessionId)) {
        workspace = bySession.get(sessionId)
        break
      }
    }
    if (workspace === undefined) {
      for (const member of lineage) {
        const path = pathKey(member.cwd)
        if (path !== undefined && byPath.has(path)) {
          workspace = byPath.get(path)
          break
        }
      }
    }
    if (rootId !== undefined) resolved.set(rootId, workspace)
    return workspace
  }
}

export function pathTail(value) {
  if (typeof value !== 'string' || value.trim() === '') return undefined
  const parts = value.replace(/[\\/]+$/, '').split(/[\\/]/)
  return parts[parts.length - 1] || undefined
}

function pathKey(value) {
  if (typeof value !== 'string' || value === '') return undefined
  const stripped = value.replace(/[\\/]+$/, '')
  return stripped === '' ? value : stripped
}
