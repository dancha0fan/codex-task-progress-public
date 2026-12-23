const $=id=>document.getElementById(id)
const tabs=[...document.querySelectorAll('nav button')]
const dialog=document.querySelector('dialog')
const labels={running:'执行中',completed:'已完成',pending:'待执行',failed:'失败',waiting:'等待中',interrupted:'已中断',unknown:'未知'}
const colors={running:'#d4d4d2',completed:'#91cfaf',failed:'#e8a398',waiting:'#edc491',interrupted:'#edc491'}
const sourceLabels={'plan-file':'任务计划文件','native-plan':'Codex 任务计划',subagents:'子代理派发记录',none:'尚未接入'}
const esc=x=>String(x??'—').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const icon=s=>s==='running'?'<span class="ring" aria-hidden="true"></span>':'<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/>'+({completed:'<path d="m6 10 3 3 5-6"/>',failed:'<path d="m7 7 6 6m0-6-6 6"/>',interrupted:'<path d="M7 10h6"/>',waiting:'<path d="M8 7v6m4-6v6"/>'}[s]||'')+'</svg>'
const tone=s=>'style="--tone:'+(colors[s]||'#aaa9a4')+'"'
const num=x=>Number.isFinite(x)?x.toLocaleString('zh-CN'):'—'
const done=a=>a.filter(x=>x.status==='completed').length
const collapsed=new Set()
let rows=new Map(),selected=null,thread=null,previous='',busy=false,currentGoal=null,agentLookup=new Map()
function sync(id,markup){
 const el=$(id)
 if(el._html===markup)return
 el.innerHTML=markup;el._html=markup
}
function showDetails(){
 const a=rows.get(selected)
 if(!a){dialog.close();return}
 dialog.querySelector('h2').textContent=a.name
 const agents=(a.agents||[]).map(id=>agentLookup.get(id)).filter((item,index,list)=>item&&list.indexOf(item)===index)
 const fields=[['状态',labels[a.status]||a.status],['来源',sourceLabels[currentGoal?.source]||'尚未接入']]
 if(a.status==='running'){
  const source={main:'主会话工具 · 唯一执行行',agent:'关联执行者',plan:'计划文件指定','dispatch-match':'执行者活动 · 按派发文本匹配标题'}
  fields.push(['图标依据',source[a.activitySource]||(stepAction(a.name)?'任务标题推断':'通用执行状态')])
 }
 if(currentGoal?.updatedAt)fields.push(['计划更新',currentGoal.updatedAt])
 const parts=[]
 if(a.summary)parts.push('<p>'+esc(a.summary)+'</p>')
 if(a.acceptance)parts.push('<h3>验收条件</h3><p>'+esc(a.acceptance)+'</p>')
 parts.push('<h3>执行者'+(agents.length?' · '+agents.length:'')+'</h3>')
 if(agents.length){
  parts.push(agents.map(p=>`<div class="member"><div class="flex"><strong>${esc(p.name)}</strong><small>${esc(labels[p.status]||p.status)}</small></div><span class="sub">${esc(p.summary||'—')}</span><div class="sub">${esc(p.model||'模型未知')} · ${esc(p.effort||'档位未知')} · Token ${num(p.tokens)}</div></div>`).join(''))
 }else parts.push('<p class="sub">尚未关联执行者</p>')
 parts.push('<dl>'+fields.map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>')
 sync('info',parts.join(''))
 if(!dialog.open)dialog.showModal()
}
$('close').onclick=()=>dialog.close()
dialog.onclose=()=>{selected=null}
function connectionIssue(message){
 $('signal').textContent=thread?'更新中断 · 上次快照':'未连接'
 $('signal').title=message
 if(!thread)$('groups').textContent=message+'。请在原会话重新打开任务进度。'
}
function render(s){
 if(s?.error||!s?.threadId){
  connectionIssue(s?.error||'等待宿主返回数据')
  return
 }
 if(thread&&s.threadId!==thread){dialog.close();collapsed.clear();previous=''}
 const continuous=thread===s.threadId
 thread=s.threadId
 $('signal').textContent='本会话';$('signal').title=''
 const key=JSON.stringify(s)
 if(previous===key)return
 const focus=document.activeElement?.dataset.key
 const goal=s.goal||{title:'当前任务',source:'none',tasks:[],total:0,completed:0,percent:0}
 currentGoal=goal
 const tasks=Array.isArray(goal.tasks)?goal.tasks:[]
 const allAgents=[s.current,...s.agents]
 agentLookup=new Map()
 for(const a of allAgents){agentLookup.set(a.id,a);agentLookup.set(a.name,a)}
 rows=new Map(tasks.map(t=>[t.id,t]))
 $('groupName').textContent=goal.title||'当前任务'
 $('count').textContent=tasks.length?'已完成 '+done(tasks)+' / '+tasks.length+' 项 · '+Math.round(done(tasks)/tasks.length*100)+'%':'等待任务计划'
 $('overall').setAttribute('aria-valuemax',tasks.length)
 $('overall').setAttribute('aria-valuenow',done(tasks))
 const progress=$('overall').firstChild
 const width=(tasks.length?done(tasks)/tasks.length*100:0)+'%'
 const prior=progress.style.width
 if(prior!==width){
  progress.style.width=width
  if(continuous&&!$('tree').hidden)move(progress,[{width:prior},{width}],410,100)
 }
 updateStats(Object.keys(labels).map(k=>{
  const n=tasks.filter(a=>a.status===k).length
  return n||['running','completed','pending'].includes(k)?`<div class="stat" ${tone(k)}><span>${icon(k)}${labels[k]}</span><b data-state="${k}" data-value="${n}"><i>${n}</i></b></div>`:''
 }).join(''),continuous)
 function group(id,title,list){
  if(!list.length)return ''
  const hidden=collapsed.has(id)
  const cards=list.map(a=>{
   const linked=(a.agents||[]).map(id=>agentLookup.get(id)).filter(Boolean)
   const active=linked.find(p=>['running','waiting'].includes(p.status))
   const kind=a.status==='waiting'?'waiting':a.status==='running'?(a.activity||stepAction(a.name)):null
   const summary=a.summary||active?.summary||''
   const status=a.status
   return `<button class="task" data-key="${esc(a.id)}" data-state="${status==='completed'?2:status==='pending'?0:1}" data-status="${esc(status)}" data-action="${esc(kind||'')}" ${tone(status)} aria-haspopup="dialog">${activity({id:a.id,status,activity:kind})}<span class="flex"><strong>${esc(a.name)}</strong><small>${esc(labels[status]||status)}</small></span>${summary?'<span class="sub">'+esc(summary)+'</span>':''}</button>`
  }).join('')
  return `<div class="group"><button class="group-title" data-key="g-${id}" aria-expanded="${!hidden}" aria-controls="children-${id}"><svg class="folder" aria-hidden="true" viewBox="0 0 20 20"><path d="M2 5a1 1 0 0 1 1-1h4l2 2h8a1 1 0 0 1 1 1v9H2ZM2 9h16"/></svg>${esc(title)}<small>${done(list)} / ${list.length}</small><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M5 8l5 5 5-5"/></svg></button><div class="children" id="children-${id}" ${hidden?'inert':''}><div>${cards}</div></div></div>`
 }
 let tree=''
 if(tasks.length){
  const phases=[],byPhase=new Map()
  for(const t of tasks){const name=t.phase||'当前计划';if(!byPhase.has(name)){byPhase.set(name,[]);phases.push(name)}byPhase.get(name).push(t)}
  tree=phases.map((name,i)=>group('phase-'+i,name,byPhase.get(name))).join('')
 }else{
  const reason=s.current.recordUnavailable?'无法核验本会话的本地记录，请确认原会话可用':'本轮还没有任务计划'
  const history=s.previousPlan?.length
   ? '<p>最近一次历史计划（仅供参考，不计入本轮）</p><ol>'+s.previousPlan.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol>'
   : ''
  tree='<div class="empty">'+reason+'<span>请在原会话让 Codex 更新任务计划，面板会自动刷新。</span>'+history+'</div>'
 }
 updateGroups(tree,continuous)
 if(focus)document.querySelector('[data-key="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true})
 const known=allAgents.filter(x=>x.tokens!=null)
 $('tokens').textContent=known.length?num(known.reduce((n,a)=>n+a.tokens,0)):'—'
 $('coverage').textContent='已上报 '+known.length+' / '+allAgents.length+' 个线程 · 含主会话'
 sync('usage',allAgents.map(a=>{
  const pct=a.window>0&&a.context!=null?Math.round(100*a.context/a.window):null
  return `<div class="usage"><div class="flex">${esc(a.name)}<span class="sub">${num(a.tokens)}<b>${pct==null?'—':pct+'%'}</b></span></div><div class="meter"><i style="width:${Math.min(100,pct??0)}%"></i></div></div>`
 }).join(''))
 if(dialog.open)showDetails()
 previous=key
}
$('groups').onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 const k=b.dataset.key
 if(k.startsWith('g-')){
  const id=k.slice(2),hide=!collapsed.has(id)
  if(hide)collapsed.add(id);else collapsed.delete(id)
  b.setAttribute('aria-expanded',!hide);b.nextElementSibling.inert=hide;refreshMotion()
 }else{selected=k;showDetails()}
}
function select(i){
 tabs.forEach((b,n)=>{b.tabIndex=i===n?0:-1;b.setAttribute('aria-selected',i===n);$(b.getAttribute('aria-controls')).hidden=i!==n})
 refreshMotion()
}
tabs.forEach((b,i)=>{b.onclick=()=>select(i);b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();select(1-i);tabs[1-i].focus()}}})
select(0)

let seq=0,origin='*',ready=false,interval
const pending=new Map()
function send(payload){parent.postMessage({jsonrpc:'2.0',...payload},origin)}
function request(method,params){
 return new Promise((resolve,reject)=>{
  const id=++seq
  const timeout=setTimeout(()=>{pending.delete(id);reject(Error('请求超时'))},10000)
  pending.set(id,x=>{clearTimeout(timeout);x.error?reject(Error(x.error.message||'宿主返回错误')):resolve(x.result)})
  send({id,method,params})
 })
}
function receive(result){
 const snapshot=result?._meta?.snapshot
 if(!snapshot)throw Error()
 render(snapshot)
}
async function refresh(){
 if(busy||document.hidden||!ready)return
 busy=true
 try{receive(await request('tools/call',{name:'task_progress_snapshot',arguments:{}}))}
 catch{connectionIssue('快照读取失败，将自动重试')}
 finally{busy=false}
}
window.addEventListener('message',e=>{
 if(e.source!==parent||!e.data||e.data.jsonrpc!=='2.0'||(origin!=='*'&&origin!==e.origin))return
 const msg=e.data
 if(pending.has(msg.id)){
  if(origin==='*'&&e.origin!=='null')origin=e.origin
  const resolve=pending.get(msg.id);pending.delete(msg.id);resolve(msg)
 }else if(msg.method==='ui/notifications/tool-result'){
  try{receive(msg.params)}catch{$('signal').textContent='等待会话数据'}
 }else if(msg.method==='ui/resource-teardown'){
  ready=false;clearInterval(interval);send({id:msg.id,result:{}})
 }
})
document.addEventListener('visibilitychange',refresh)
async function init(){
 if(parent===window){connectionIssue('请从 Codex 的插件入口打开');return}
 try{
  const host=await request('ui/initialize',{protocolVersion:'2026-01-26',appInfo:{name:'task-progress',version:'1.2.2'},appCapabilities:{}})
  send({method:'ui/notifications/initialized'})
  if(!host.hostCapabilities?.serverTools){connectionIssue('宿主未提供刷新能力');return}
  ready=true;interval=setInterval(refresh,2000)
  await refresh()
 }catch{connectionIssue('宿主未响应')}
}
init()
