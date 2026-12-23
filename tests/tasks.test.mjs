import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { buildGoal, parsePlanFile, normalizeStatus, readPlanFile } from '../src/tasks.mjs'

test('normalizes task status aliases', () => {
  assert.equal(normalizeStatus('in_progress'), 'running')
  assert.equal(normalizeStatus('done'), 'completed')
  assert.equal(normalizeStatus('blocked'), 'failed')
  assert.equal(normalizeStatus('mystery'), 'unknown')
})

test('parses phased and flat plan files with safe defaults', () => {
  const plan = parsePlanFile(JSON.stringify({
    title: '真实任务计划',
    updatedAt: '2026-12-22T10:00:00+08:00',
    phases: [
      { name: '调研', tasks: [{ id: 'inspect', title: '核对数据源', status: 'done', summary: '已确认', acceptance: '字段齐全' }] },
      { name: '实现', tasks: [{ title: '接入进度', status: 'in_progress', agents: ['a1'] }, null, { title: '' }] },
    ],
  }))
  assert.equal(plan.title, '真实任务计划')
  assert.equal(plan.tasks.length, 2)
  assert.deepEqual(plan.tasks.map(task => [task.phase, task.name, task.status]), [
    ['调研', '核对数据源', 'completed'],
    ['实现', '接入进度', 'running'],
  ])
  assert.deepEqual(plan.tasks[1].agents, ['a1'])
  assert.equal(parsePlanFile('{bad json'), null)
  assert.equal(parsePlanFile(JSON.stringify({ title: 'no tasks' })), null)
})

test('builds native plan progress and links matching subagent assignments', () => {
  const snapshot = {
    threadId: '00000000-0000-4000-8000-000000000001',
    goalTitle: '真实任务',
    plan: [
      { step: '核对真实任务', status: 'completed' },
      { step: '完善展示', status: 'running' },
    ],
    agents: [{ id: 'child-1', name: 'alpha', status: 'running', activity: 'read' }],
  }
  const goal = buildGoal(snapshot, { assignments: [{ prompt: '核对真实任务并整理结果', receiverIds: ['child-1'] }] })
  assert.equal(goal.source, 'native-plan')
  assert.deepEqual([goal.completed, goal.total, goal.percent], [1, 2, 50])
  assert.deepEqual(goal.tasks[0].agents, ['child-1'])
})

test('prefers a real-time plan file and reads per-thread plans before project plans', t => {
  const dir = mkdtempSync(join(tmpdir(), 'task-goal-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const home = join(dir, 'home')
  const cwd = join(dir, 'project')
  const threadId = '00000000-0000-4000-8000-000000000001'
  mkdirSync(join(home, 'task-progress', 'plans'), { recursive: true })
  mkdirSync(join(cwd, '.codex'), { recursive: true })
  writeFileSync(join(cwd, '.codex', 'task-plan.json'), JSON.stringify({ title: '项目计划', tasks: [{ title: '项目任务', status: 'pending' }] }), 'utf8')
  writeFileSync(join(home, 'task-progress', 'plans', `${threadId}.json`), JSON.stringify({ title: '会话计划', tasks: [{ title: '会话任务', status: 'completed' }] }), 'utf8')
  const loaded = readPlanFile({ home, threadId, cwd })
  assert.equal(loaded.title, '会话计划')
  const goal = buildGoal({ threadId, cwd, goalTitle: 'fallback', agents: [] }, { home })
  assert.equal(goal.source, 'plan-file')
  assert.equal(goal.title, '会话计划')
  assert.deepEqual([goal.completed, goal.total, goal.percent], [1, 1, 100])
})

test('falls back to current-turn subagent assignments without exposing prompts', () => {
  const snapshot = {
    threadId: '00000000-0000-4000-8000-000000000001',
    goalTitle: '真实任务',
    plan: [],
    agents: [
      { id: 'child-1', name: 'alpha', status: 'completed' },
      { id: 'child-2', name: 'beta', status: 'running', activity: 'terminal' },
    ],
  }
  const goal = buildGoal(snapshot, { assignments: [
    { prompt: '推荐模型与档位 local High。整理数据。internal-private-marker', receiverIds: ['child-1'] },
    { prompt: '推荐模型与档位 local High。运行测试。internal-private-marker', receiverIds: ['child-2'] },
  ] })
  assert.equal(goal.source, 'subagents')
  assert.deepEqual(goal.tasks.map(task => task.name), ['整理数据', '运行测试'])
  assert.deepEqual(goal.tasks.map(task => task.status), ['completed', 'running'])
  assert.equal(goal.percent, 50)
  assert.doesNotMatch(JSON.stringify(goal), /internal-private-marker/)
})

test('concurrent native tasks reject ambiguous dispatch and main activity',()=>{
  const snapshot = {
    plan: ['第一项工作','第二项工作','第三项工作'].map(step=>({step,status:'running'})),
    current: {status:'running',activity:'uploading'},
    agents: [{id:'one',status:'running',activity:'writing'},{id:'two',status:'waiting'}],
  }
  const assignments = [
    {prompt:'第一项工作和第三项工作',receiverIds:['two']},
    {prompt:'完成第一项工作',receiverIds:['one']},
    {prompt:'第二项工作',receiverIds:['two']},
  ]
  const goal = buildGoal(snapshot,{assignments})
  assert.deepEqual(goal.tasks.map(task=>task.activity),['writing','waiting',null])
  assert.equal(goal.completed,0)
  snapshot.agents[0].status='failed'
  assert.equal(buildGoal(snapshot,{assignments}).tasks[0].activity,null)
})

test('file activity whitelist preserves all new hints and rejects unknown markup',()=>{
  const kinds = ['writing','sorting','uploading','branching','waiting','checking']
  const tasks = [...kinds,'<svg>'].map(activity=>({title:'工作',activity}))
  assert.deepEqual(parsePlanFile(JSON.stringify({tasks})).tasks.map(t=>t.activity),[...kinds,null])
})

test('shared agent activity is not copied to several running tasks',()=>{
  const snapshot = {
    plan: ['第一项工作','第二项工作'].map(step=>({step,status:'running'})),
    agents: [{id:'one',status:'running',activity:'writing'}],
  }
  const assignments = snapshot.plan.map(({step})=>({prompt:step,receiverIds:['one']}))
  assert.deepEqual(buildGoal(snapshot,{assignments}).tasks.map(task=>task.activity),[null,null])
})
