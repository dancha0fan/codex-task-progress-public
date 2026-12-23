import { validActivity } from './activity.mjs'
import { readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { sanitizeText } from './plan.mjs'

const VALID_ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const MAX_TASKS = 200
const MAX_FILE_BYTES = 512 * 1024
const STATUS_ALIASES = Object.freeze({
  pending: 'pending', todo: 'pending', queued: 'pending',
  in_progress: 'running', inprogress: 'running', running: 'running', active: 'running', doing: 'running',
  completed: 'completed', complete: 'completed', done: 'completed', success: 'completed', succeeded: 'completed',
  failed: 'failed', error: 'failed', blocked: 'failed', waiting: 'waiting',
  interrupted: 'interrupted', cancelled: 'interrupted', canceled: 'interrupted', aborted: 'interrupted',
})

export function normalizeStatus(value) {
  return STATUS_ALIASES[String(value ?? '').trim().toLowerCase()] ?? 'unknown'
}

function normalizeCwd(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  return resolve(value.replace(/^\\\\\?\\/, ''))
}

function shorten(value, limit = 64) {
  const text = sanitizeText(String(value ?? ''))
  const chars = Array.from(text)
  return chars.length > limit ? `${chars.slice(0, limit - 1).join('')}…` : text
}

function validTaskId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value)
}

function parseTask(item, index, defaultPhase) {
  if (typeof item === 'string') {
    const title = shorten(item, 160)
    return title ? { id: `task-${index}`, phase: defaultPhase, name: title, status: 'pending', summary: '', acceptance: '', agents: [], activity: null } : null
  }
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null
  const name = shorten(item.title ?? item.step ?? item.name ?? item.text, 160)
  if (!name) return null
  const phase = shorten(item.phase ?? item.group ?? defaultPhase, 48) || defaultPhase
  const id = validTaskId(item.id) ? item.id : `task-${index}`
  const activity = validActivity(item.activity) ? item.activity : null
  return {
    id,
    phase,
    name,
    status: normalizeStatus(item.status),
    summary: shorten(item.summary ?? item.note ?? item.detail ?? '', 160),
    acceptance: shorten(item.acceptance ?? item.accept ?? item.doneWhen ?? item.done_when ?? '', 160),
    agents: Array.isArray(item.agents) ? item.agents.filter(value => typeof value === 'string' && value.trim()).slice(0, 20).map(value => value.trim()) : [],
    activity,
  }
}

export function parsePlanFile(raw) {
  let data
  try { data = JSON.parse(raw) } catch { return null }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  let source = []
  if (Array.isArray(data.phases)) {
    for (const phase of data.phases) {
      if (!phase || typeof phase !== 'object' || !Array.isArray(phase.tasks)) continue
      const phaseName = shorten(phase.name ?? phase.title ?? '当前计划', 48) || '当前计划'
      for (const task of phase.tasks) {
        const taskPhase = typeof task === 'object' && task ? task.phase : undefined
        source.push({ ...(typeof task === 'object' && task ? task : {}), phase: typeof task === 'string' ? phaseName : taskPhase ?? phaseName })
      }
    }
  } else if (Array.isArray(data.tasks)) {
    source = data.tasks
  } else {
    return null
  }
  const seen = new Set()
  const tasks = []
  for (const item of source.slice(0, MAX_TASKS)) {
    const task = parseTask(item, tasks.length, '当前计划')
    if (!task) continue
    if (seen.has(task.id)) task.id = `${task.id}-${tasks.length}`
    seen.add(task.id)
    tasks.push(task)
  }
  return {
    title: shorten(data.title ?? data.goal ?? '', 64),
    updatedAt: typeof data.updatedAt === 'string' ? shorten(data.updatedAt, 64) : null,
    tasks,
  }
}

export function readPlanFile({ home, threadId, cwd } = {}) {
  const candidates = []
  if (home && VALID_ID.test(String(threadId ?? ''))) candidates.push(join(resolve(home), 'task-progress', 'plans', `${threadId}.json`))
  const normalizedCwd = normalizeCwd(cwd)
  if (normalizedCwd) candidates.push(join(normalizedCwd, '.codex', 'task-plan.json'))
  for (const path of candidates) {
    try {
      const stat = statSync(path)
      if (!stat.isFile() || stat.size > MAX_FILE_BYTES) continue
      const plan = parsePlanFile(readFileSync(path, 'utf8'))
      if (plan) return { ...plan, path }
    } catch {
      // Missing or unreadable plan files are normal; fall back to session data.
    }
  }
  return null
}

function promptTitle(prompt) {
  const text = sanitizeText(prompt).replace(/^推荐模型与档位[^。]*。?/, '')
  const first = text.split(/[。\n]/)[0].trim()
  return shorten(first || text, 64)
}

function normalizeMatch(value) {
  return String(value ?? '').replace(/\s+/g, '').toLowerCase()
}

function linkAssignments(tasks, assignments) {
  for (const assignment of assignments) {
    const prompt = normalizeMatch(assignment.prompt)
    const matches = tasks.filter(task => {
      const title = normalizeMatch(task.name)
      return title.length >= 4 && prompt.includes(title)
    })
    if (matches.length === 1) {
      const task = matches[0]
      task.agents = [...new Set([...task.agents, ...(assignment.receiverIds ?? [])])]
    }
  }
}

function assignmentStatus(item, agentsById) {
  const statuses = (item.receiverIds ?? []).map(id => agentsById.get(id)?.status).filter(Boolean)
  if (statuses.includes('running')) return 'running'
  if (statuses.includes('waiting')) return 'waiting'
  if (statuses.includes('failed')) return 'failed'
  if (statuses.includes('interrupted')) return 'interrupted'
  if (statuses.length && statuses.every(status => status === 'completed')) return 'completed'
  if (item.status === 'failed') return 'failed'
  return 'pending'
}

export function buildGoal(snapshot, { home, assignments = [] } = {}) {
  const agentsById = new Map((snapshot.agents ?? []).map(agent => [agent.id, agent]))
  const filePlan = readPlanFile({ home, threadId: snapshot.threadId, cwd: snapshot.cwd })
  let tasks = []
  let source = 'none'
  if (filePlan?.tasks?.length) {
    source = 'plan-file'
    tasks = filePlan.tasks
  } else if (snapshot.plan?.length) {
    source = 'native-plan'
    tasks = snapshot.plan.map((step, index) => ({
      id: `plan-${index}`,
      phase: shorten(step.phase ?? '当前计划', 48) || '当前计划',
      name: shorten(step.step, 160),
      status: normalizeStatus(step.status),
      summary: '',
      acceptance: '',
      agents: [],
      activity: null,
    })).filter(task => task.name)
  } else if (assignments.length) {
    source = 'subagents'
    tasks = assignments.slice(-MAX_TASKS).map((item, index) => {
      return {
        id: `agent-task-${index}`,
        phase: '子代理任务',
        name: promptTitle(item.prompt),
        status: assignmentStatus(item, agentsById),
        summary: '',
        acceptance: '',
        agents: [...new Set(item.receiverIds ?? [])],
        activity: null,
      }
    }).filter(task => task.name)
  }
  // Never broadcast one dispatch to several steps mentioned in its prompt.
  if (source === 'native-plan') linkAssignments(tasks, assignments)
  const running = tasks.filter(task => task.status === 'running')
  const main = snapshot.current
  const workers = snapshot.agents ?? []
  const byTask = new Map()
  const owners = new Map()
  for (const task of running) {
    const linked = new Set()
    for (const id of task.agents) {
      const named = workers.filter(agent => agent.name === id)
      const agent = agentsById.get(id) ?? (named.length === 1 ? named[0] : null)
      if (agent) linked.add(agent)
    }
    byTask.set(task, [...linked])
    for (const agent of linked) owners.set(agent, (owners.get(agent) ?? 0) + 1)
  }
  for (const task of tasks) {
    if (task.status !== 'running') {
      task.activity = task.status === 'waiting' ? 'waiting' : null
      continue
    }
    const linked = byTask.get(task).filter(agent => owners.get(agent) === 1)
    const worker = linked.find(agent => agent.status === 'running' && validActivity(agent.activity))
    const waiting = linked.some(agent => agent.status === 'waiting') && !linked.some(agent => agent.status === 'running')
    const ownsCall = source !== 'subagents' && !task.agents.length && running.length === 1 &&
      (source === 'plan-file' || main?.activityStep === task.name)
    const live = ownsCall && ['running','waiting'].includes(main?.status) ? main.activity : null
    const observed = worker?.activity ?? (waiting ? 'waiting' : live)
    if (observed) {
      task.activity = observed
      task.activitySource = worker || waiting
        ? (source === 'native-plan' ? 'dispatch-match' : 'agent')
        : 'main'
    } else if (task.activity) task.activitySource = 'plan'
  }
  const completed = tasks.filter(task => task.status === 'completed').length
  const total = tasks.length
  return {
    title: filePlan?.title || shorten(snapshot.goalTitle, 64) || '当前任务',
    source,
    updatedAt: filePlan?.updatedAt ?? null,
    tasks,
    total,
    completed,
    percent: total ? Math.round((completed / total) * 100) : 0,
  }
}
