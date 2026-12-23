import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import {resolve,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Observer,validId} from './src/session.mjs'

const uri='ui://task-progress/panel-v1.html',mimeType='text/html;profile=mcp-app'
// Installed plugins live under CODEX_HOME/plugins/cache/market/name/version.
const root=fileURLToPath(new URL('.',import.meta.url))
const cache=resolve(root,'../../..')
const home=basename(cache)==='cache' && basename(resolve(cache,'..'))==='plugins'
 ?resolve(cache,'../..'):undefined
const app=new Observer(home)
const resource={uri,name:'任务进度',mimeType}
const tools=['open_task_progress','task_progress_snapshot'].map((name,i)=>({
 name,title:i?'刷新当前任务进度':'任务进度',
 description:i?'读取此会话任务进度的只读快照。':'打开此会话的任务树和资源用量。',
 inputSchema:{type:'object',properties:{},additionalProperties:false},
 annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true},
 _meta:i?{ui:{visibility:['app']}}:{ui:{resourceUri:uri,visibility:['app','model']},'openai/ui':{entrypoints:[{type:'thread'}]}}
}))
function invoke(params){
 const meta=params._meta||{}
 const id=meta.threadId
 if(Object.keys(params.arguments??{}).length || !tools.some(t=>t.name===params.name))throw Error()
 let snapshot
 if(!validId(id))snapshot={error:'当前工具调用未携带会话标识，未读取数据'}
 else try{snapshot=app.read(id)}catch{snapshot={error:'暂时无法读取此会话的本地记录'}}
 const text=snapshot.error??(snapshot.previousPlan?'本轮暂无计划，面板可查看历史步骤。':'本会话有 '+snapshot.agents.length+' 个子代理，'+snapshot.plan.length+' 个计划步骤，任务进度 '+snapshot.goal.completed+' / '+snapshot.goal.total+'。')
 return {content:[{type:'text',text}],_meta:{snapshot}}
}
function dispatch(method,p){
 switch(method){
 case 'initialize':return {protocolVersion:['2025-11-25','2025-06-18','2025-03-26','2024-11-05'].includes(p.protocolVersion)?p.protocolVersion:'2025-11-25',capabilities:{tools:{},resources:{}},serverInfo:{name:'task-progress',title:'任务进度',version:'1.2.2'}}
 case 'ping':return {}
 case 'tools/list':return {tools}
 case 'resources/list':return {resources:[resource]}
 case 'resources/templates/list':return {resourceTemplates:[]}
 case 'resources/read':
  if(p.uri!==uri)throw Error()
  return {contents:[{...resource,text:readFileSync(new URL('./ui/panel.html',import.meta.url),'utf8'),_meta:{ui:{prefersBorder:false,csp:{connectDomains:[],resourceDomains:[]}}}}]}
 case 'tools/call':return invoke(p)
 default:throw new RangeError()
 }
}
const input=createInterface({input:process.stdin,crlfDelay:Infinity})
for await(const line of input){
 let req
 try{
  req=JSON.parse(line)
  if(req.id==null)continue
  const result=dispatch(req.method,req.params??{})
  process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:req.id,result})+'\n')
 }catch(e){
  const code=!req?-32700:e instanceof RangeError?-32601:-32602
  process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:req?.id??null,error:{code,message:'请求不可用'}})+'\n')
 }
}
app.close()
