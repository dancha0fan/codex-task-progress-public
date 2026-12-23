const descriptions = {
  search: '正在查找资料',
  read: '正在阅读文件',
  terminal: '正在执行命令',
  writing: '正在书写',
  sorting: '正在排序',
  uploading: '正在上传',
  branching: '正在派发任务',
  waiting: '正在等待',
  checking: '正在检查',
  verify: '正在核对结果',
}

export const validActivity = kind => typeof kind === 'string' && Object.hasOwn(descriptions, kind)

function commandKind(command) {
  if (Array.isArray(command)) {
    const [exe, flag, script] = command
    if (/^(?:.*[\\/])?(?:pwsh|powershell|bash|sh)(?:\.exe)?$/i.test(exe) && /^-(command|lc|c)$/i.test(flag)) {
      return commandKind(script)
    }
    return commandKind(command.join(' '))
  }
  if (typeof command !== 'string') return 'terminal'
  const text = command.trim().replace(/^\$ErrorActionPreference\s*=\s*['"]Stop['"]\s*;\s*/i, '')
  // Never label a compound shell program by a word found inside it.
  if (/[;\r\n|&]/.test(text)) return 'terminal'
  if (/^(sort|sort-object|sort\.exe)(?:\s|$)/i.test(text)) return 'sorting'
  if (/^(git\s+push|gh\s+release\s+upload)(?:\s|$)/i.test(text)) return 'uploading'
  if (/^(set-content|add-content|out-file|apply_patch)\s/i.test(text)) return 'writing'
  if (/^(npm\s+(?:run\s+)?(?:test|lint|check)|pytest|cargo\s+test|go\s+test)(?:\s|$)/i.test(text)) return 'checking'
  if (/^(rg|grep|findstr|select-string|git\s+grep)\s/i.test(text)) return 'search'
  if (/^(get-content|cat|head|tail|more|less)\s/i.test(text)) return 'read'
  if (/^(compare-object|diff|git\s+diff|git\s+status|node\s+--check)\b/i.test(text)) return 'verify'
  return 'terminal'
}

export function activityKind(p) {
  if (p.type === 'item_started' && p.item?.type === 'CollabAgentToolCall') {
    return activityKind({type:'function_call', name:p.item.tool})
  }
  if (p.type === 'patch_apply_begin') return 'writing'
  if (p.type === 'web_search_begin') return 'search'
  if (p.type === 'web_search_call') return 'search'
  if (['exec_command_begin','exec_begin','exec_command'].includes(p.type)) return commandKind(p.command)
  if (!['function_call','custom_tool_call','mcp_tool_call_begin','local_shell_call'].includes(p.type)) return null
  const tool=String(p.name || p.invocation?.tool || p.tool || '').split('__').pop()
  if (['exec_command','shell_command','shell','exec'].includes(tool) || p.type==='local_shell_call') {
    let args = p.arguments ?? p.action ?? p.invocation?.arguments
    if (typeof args === 'string') {
      try { args = JSON.parse(args) } catch { return 'terminal' }
    }
    return commandKind(args?.cmd ?? args?.command)
  }
  if (/^(apply_patch|write_file|edit_file|create_or_update_file)$/.test(tool)) return 'writing'
  if (/^(sort|sort_rows|sort_range)$/.test(tool)) return 'sorting'
  if (/^(upload|upload_file|push_files)$/.test(tool)) return 'uploading'
  if (/^(spawn_agent|followup_task)$/.test(tool)) return 'branching'
  if (/^(wait|wait_agent|wait_for_agent|request_user_input)$/.test(tool)) return 'waiting'
  if (/^(check|run_tests|lint|typecheck)$/.test(tool)) return 'checking'
  if (/^(web_search|search|search_files|search_code|search_query|find_files|file_search)$/.test(tool)) return 'search'
  if (/^(read_file|read_text_file|fetch_file|read_mcp_resource|read_doc_markdown|read_skill)$/.test(tool)) return 'read'
  if (/^(compare|compare_files|verify|verify_state|check_status|validate)$/.test(tool)) return 'verify'
  return null
}

const endings = new Set([
  'function_call_output', 'custom_tool_call_output', 'exec_command_end', 'exec_end',
  'mcp_tool_call_end', 'patch_apply_end', 'web_search_end', 'item_completed',
])

export function updateActivity(s, p) {
  if (p.type === 'task_started' || !['running', 'waiting'].includes(s.status) || p.type === 'task_complete') {
    s.calls = new Map()
    s.activity = null
    s.activityStep = null
    return
  }
  const key = p.call_id ?? p.item?.id ?? p.id ?? 'local'
  s.calls ??= new Map()
  if (endings.has(p.type)) {
    s.calls.delete(key)
  } else if (p.type === 'web_search_call' && ['completed','failed','cancelled'].includes(p.status)) {
    s.calls.delete(key)
    if (p.status === 'completed') s.summary = '已完成资料检索'
  } else {
    const kind = activityKind(p)
    if (!kind) return
    // A second begin event may describe the same call after the plan changed.
    const running = s.plan?.filter(step => step.status === 'running') ?? []
    const step = running.length === 1 ? running[0].step : null
    if (!s.calls.has(key)) s.calls.set(key, {kind, step, input:p.name === 'request_user_input'})
  }
  const calls = [...s.calls.values()]
  const active = calls.find(call => call.input) ?? calls.at(-1)
  s.activity = active?.kind ?? null
  s.activityStep = active?.step ?? null
  if (s.activity) s.summary = descriptions[s.activity]
}
