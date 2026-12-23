import test from 'node:test'
import assert from 'node:assert/strict'
import {activityKind,updateActivity} from '../src/activity.mjs'
const call=(cmd,call_id='a')=>({type:'function_call',name:'exec_command',status:'completed',arguments:JSON.stringify({cmd}),call_id})
test('classify only a known operation, not words in arguments',()=>{
 for(const [cmd,kind] of [['rg test file','search'],["$ErrorActionPreference='Stop'; Get-Content a",'read'],['node --test x','terminal'],['git diff --stat','verify'],['echo Get-Content','terminal'],['cat a; node b','terminal']])assert.equal(activityKind(call(cmd)),kind)
 assert.equal(activityKind({type:'function_call',name:'mcp__github__fetch_file'}),'read')
 assert.equal(activityKind({type:'function_call',name:'other'}),null)
})
test('parallel calls finish independently, no private payload is retained',()=>{
 const s={status:'running'}
 updateActivity(s,call('rg private.txt'))
 updateActivity(s,call('cat private.txt','b'))
 assert.equal(s.activity,'read')
 updateActivity(s,{type:'function_call_output',call_id:'b'})
 assert.equal(s.activity,'search')
 assert.doesNotMatch(JSON.stringify(s),/private/)
 updateActivity(s,{type:'function_call_output',call_id:'a'})
 assert.equal(s.activity,null)
 assert.equal(s.status,'running')
})
test('completion and interruption discard activity; completed searches do not loop',()=>{
 for(const status of ['interrupted','failed','completed','waiting']){
  const s={status:'running'}
  updateActivity(s,{type:'web_search_call',status:'completed'})
  assert.equal(s.activity,null)
  updateActivity(s,call('git diff'))
  s.status=status
  updateActivity(s,{type:'task_complete'})
  assert.equal(s.activity,null)
 }
})

test('six new operations use exact tool names or simple commands',()=>{
 for(const [name,kind] of [['apply_patch','writing'],['mcp__sheets__sort_range','sorting'],
  ['upload_file','uploading'],['spawn_agent','branching'],['wait_agent','waiting'],
  ['run_tests','checking'],['compare_files','verify'],['fake_upload_file',null]]){
  assert.equal(activityKind({type:'function_call',name}),kind)
 }
 assert.equal(activityKind({type:'custom_tool_call',name:'apply_patch'}),'writing')
 assert.equal(activityKind({type:'exec_command_begin',command:['pwsh','-Command','Sort-Object x']}),'sorting')
 assert.equal(activityKind({type:'mcp_tool_call_begin',invocation:{tool:'upload_file'}}),'uploading')
 assert.equal(activityKind(call('git push origin topic')),'uploading')
 assert.equal(activityKind(call('echo git push')),'terminal')
 assert.equal(activityKind(call('npm test')),'checking')
 assert.equal(activityKind(call('npm test; git push')),'terminal')
})

test('paired begins and ends release the icon without completing a task',()=>{
 const s={status:'running'}
 for(const [start,end,kind] of [
  [{type:'item_started',item:{id:'a',type:'CollabAgentToolCall',tool:'spawn_agent'}},'item_completed','branching'],
  [{type:'patch_apply_begin',call_id:'a'},'patch_apply_end','writing'],
  [{type:'mcp_tool_call_begin',invocation:{tool:'check'},call_id:'a'},'mcp_tool_call_end','checking'],
 ]){
  updateActivity(s,start)
  assert.equal(s.activity,kind)
  updateActivity(s,{type:end,call_id:'a',success:false})
  assert.equal(s.activity,null)
  assert.equal(s.status,'running')
 }
})
