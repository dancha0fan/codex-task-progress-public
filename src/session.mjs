import {updateActivity} from './activity.mjs'
import { DatabaseSync } from 'node:sqlite'
import { join, resolve, relative, isAbsolute, basename } from 'node:path'
import { homedir } from 'node:os'
import { Tail } from './tail.mjs'
import { descendants } from './tree.mjs'
import { metrics } from './metrics.mjs'
import { summarize } from './summary.mjs'
import { readPlanUpdate, sanitizeText } from './plan.mjs'
import { buildGoal } from './tasks.mjs'

export const validId = id => typeof id==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
const pending = () => ({status:'unknown',summary:'尚无执行记录',tokens:null,context:null,window:null,plan:[]})
function consume(s,e) {
 const p=e?.payload
 if(!p)return
 if(e.type==='session_meta'){
  if(p.id!==s.id || (s.parentId && p.source?.subagent?.thread_spawn?.parent_thread_id!==s.parentId))throw Error('scope')
  s.bound=true
 }
 if(!s.bound)return
 const start=e.type==='event_msg' && ['task_started','turn_started'].includes(p.type)
 if(!start && p.turn_id && s.turn && s.turn!==p.turn_id)return
 if(e.type==='turn_context'){s.model=p.model??s.model;s.effort=p.effort??s.effort}
 const values=metrics(e)
 if(values)for(const [key,value] of Object.entries(values))if(value!=null)s[key]=value
 if(e.type==='response_item'){
  const update=readPlanUpdate(e)
  if(update){s.previousPlan=null;s.plan=update.steps;s.planExplanation=update.explanation}
 }
 if(e.type==='event_msg'){
  if(start){
   if(p.turn_id && s.turn===p.turn_id)return
   if(s.plan.length)s.previousPlan=s.plan.map(({step})=>step)
   s.calls=new Map();s.activity=null
   s.turn=p.turn_id;s.status='running';s.plan=[];s.planExplanation=null;s.assignments=[]
   s.window=p.model_context_window??s.window
  }
  if(p.type==='item_completed' && p.item?.type==='CollabAgentToolCall' && p.item.tool==='spawn_agent'){
   const item=p.item
   s.assignments??=[]
   s.assignments.push({
    id:item.id??null,
    prompt:sanitizeText(String(item.prompt??'')),
    receiverIds:Array.isArray(item.receiver_thread_ids)?item.receiver_thread_ids.filter(id=>validId(id)):[],
    model:item.model??null,
    effort:item.reasoning_effort??null,
    status:item.status??'unknown',
    turnId:p.turn_id??s.turn??null,
   })
   if(s.assignments.length>200)s.assignments.shift()
  }
  if(['turn_aborted','task_aborted','task_cancelled','task_interrupted'].includes(p.type))s.status='interrupted'
  if(['task_failed','error'].includes(p.type))s.status='failed'
  if(['task_complete','task_completed','turn_complete','turn_completed'].includes(p.type) && !['failed','interrupted'].includes(s.status))s.status='completed'
 }
 if(s.status==='running' || s.status==='waiting'){
  const msg=summarize(e)
  if(msg)s.summary=msg
  if(p.name==='request_user_input')s.status='waiting'
  if(s.status==='waiting' && p.type==='function_call_output' && s.calls?.get(p.call_id??p.id??'local')?.input)s.status='running'
 }else s.summary=({completed:'本轮已结束',failed:'执行出错',interrupted:'本轮已中断'})[s.status]??'等待执行记录'
 if(e.type==='event_msg'||e.type==='response_item')updateActivity(s,p)
}

export class Observer {
 constructor(home=process.env.CODEX_HOME||join(homedir(),'.codex')){
  this.home=resolve(home)
  this.cache=new Map()
 }
 read(id){
  if(!validId(id))throw Error('unbound')
  this.db??=new DatabaseSync(join(this.home,'state_5.sqlite'),{readOnly:true,timeout:1000})
  this.columns??=new Set(this.db.prepare('PRAGMA table_info(threads)').all().map(column=>column.name))
  const column=(name,alias)=>this.columns.has(name)?`t.${name} AS ${alias}`:`NULL AS ${alias}`
  this.stmt??=this.db.prepare(`WITH RECURSIVE branch(id) AS (
    SELECT id FROM threads WHERE id=?
    UNION SELECT e.child_thread_id FROM thread_spawn_edges e JOIN branch b ON e.parent_thread_id=b.id
   ) SELECT t.id,t.rollout_path AS path,t.agent_nickname AS name,t.model,t.reasoning_effort AS effort,
   ${column('cwd','cwd')},${column('title','threadTitle')},${column('name','threadName')},
   e.parent_thread_id AS parentId,e.status AS edge
   FROM branch b JOIN threads t ON b.id=t.id LEFT JOIN thread_spawn_edges e ON e.child_thread_id=t.id
   ORDER BY t.created_at_ms,t.id`)
  const nodes=this.stmt.all(id)
  const root=nodes.find(x=>x.id===id)
  if(!root)throw Error('missing')
  const agentRows=descendants(id,nodes)
  const currentRow=this.row(root,true)
  const assignments=currentRow.assignments??[]
  delete currentRow.assignments
  const rows=[currentRow,...agentRows.map(x=>this.row(x))]
  const [current,...agents]=rows
  current.name='主会话';current.parentId=null
  const snapshot={threadId:id,status:current.status,plan:current.plan,planExplanation:current.planExplanation??null,agents,current,cwd:root.cwd??null,goalTitle:root.threadName||root.threadTitle||'当前任务'}
  snapshot.goal=buildGoal(snapshot,{home:this.home,assignments})
  delete current.activityStep
  // A finished turn cannot still be executing its last native plan.
  if(snapshot.goal.source==='native-plan' && ['completed','failed','interrupted'].includes(current.status)){
   for(const task of snapshot.goal.tasks){
    if(['running','waiting'].includes(task.status))task.status='unknown'
   }
  }
  if(!snapshot.goal.total && current.previousPlan?.length)snapshot.previousPlan=current.previousPlan
  delete current.previousPlan
  return snapshot
 }
 row(x,includeAssignments=false){
  const fallback={id:x.id,parentId:x.parentId,name:x.name||'Agent '+x.id.slice(-5),model:x.model,effort:x.effort,...pending(),recordUnavailable:true}
  if(!validId(x.id)||!x.path)return fallback
  let path=x.path
  if(process.platform==='win32' && path.startsWith('\\\\?\\'))path=path.slice(4)
  const rel=relative(join(this.home,'sessions'),path)
  const file=basename(path)
  // Older rollouts may append a second UUID after the thread ID.
  const legacy=file.endsWith('.jsonl') && file.includes(x.id+'_') && validId(file.split(x.id+'_').at(-1).slice(0,-6))
  if(isAbsolute(rel)||rel.startsWith('..')||(!file.endsWith(x.id+'.jsonl')&&!legacy))return fallback
  let item=this.cache.get(x.id)
  if(!item||item.path!==path){
   item={path,tail:new Tail(path),state:{...fallback,assignments:[]}}
   this.cache.set(x.id,item)
  }
  try{
   const events=item.tail.read()
   if(item.tail.reset)item.state={...fallback,assignments:[]}
   for(const event of events)consume(item.state,event)
   if(!item.state.bound)return fallback
  }catch{this.cache.delete(x.id);return fallback}
  const {turn,bound,calls,activityStep,assignments,previousPlan,recordUnavailable,...out}=item.state
  if(includeAssignments){out.assignments=assignments??[];out.activityStep=activityStep}
  if(includeAssignments && previousPlan)out.previousPlan=previousPlan
  if(x.edge==='closed'&&['running','waiting'].includes(out.status)){
   out.status='interrupted';out.activity=null;out.summary='会话已关闭，未收到完成记录'
  }
  return out
 }
 close(){this.db?.close();this.db=null;this.stmt=null;this.columns=null;this.cache.clear()}
}
