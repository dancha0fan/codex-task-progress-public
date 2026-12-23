const MAX_LENGTH = 30

const TOOL_SUMMARIES = Object.freeze({
  apply_patch: '修改文件',
  close_agent: '关闭子代理',
  exec: '执行命令',
  exec_command: '执行命令',
  local_shell: '执行命令',
  local_shell_call: '执行命令',
  read_mcp_resource: '读取 MCP 资源',
  request_user_input: '等待输入',
  shell: '执行命令',
  shell_command: '执行命令',
  spawn_agent: '启动子代理',
  update_plan: '更新计划',
  view_image: '查看图片',
  wait: '等待子代理',
  write_stdin: '向终端输入',
})

const ACTIVE_SUMMARIES = Object.freeze({
  mcp_call: '调用 MCP 工具',
  mcp_tool_call: '调用 MCP 工具',
  mcp_tool_call_begin: '调用 MCP 工具',
})

function asObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value
    : null
}

function token(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function limit(text) {
  return typeof text === 'string'
    ? Array.from(text).slice(0, MAX_LENGTH).join('')
    : null
}

function failedEvent(payload, status) {
  const exitCode = payload.exit_code ?? payload.exitCode
  return (
    status === 'failed' ||
    status === 'error' ||
    status === 'interrupted' ||
    payload.success === false ||
    (typeof exitCode === 'number' && exitCode !== 0)
  )
}

export function summarize(event) {
  const root = asObject(event)
  if (!root) return null

  const payload = asObject(root.payload) ?? root
  const outerType = token(root.type)
  const innerType = token(payload.type)
  const eventType = innerType || outerType
  const status = token(payload.status) || token(root.status)

  if (eventType === 'task_started' || eventType === 'turn_started') {
    return limit('任务开始')
  }

  if (
    eventType === 'task_complete' ||
    eventType === 'task_completed' ||
    eventType === 'turn_complete' ||
    eventType === 'turn_completed'
  ) {
    return limit('任务完成')
  }

  if (
    eventType === 'turn_aborted' ||
    eventType === 'task_aborted' ||
    eventType === 'task_cancelled' ||
    eventType === 'task_interrupted'
  ) {
    return limit('任务已中断')
  }

  if (eventType === 'task_failed' || eventType === 'error') {
    return limit('任务失败')
  }

  if (eventType === 'exec_command' || eventType === 'exec_command_begin' || eventType === 'exec_begin') {
    return limit('正在执行命令')
  }

  if (eventType === 'exec_command_end' || eventType === 'exec_end') {
    return limit(failedEvent(payload, status) ? '命令执行失败' : '命令执行完成')
  }

  if (eventType === 'patch_apply_begin') {
    return limit('正在修改文件')
  }

  if (eventType === 'patch_apply_end') {
    return limit(failedEvent(payload, status) ? '文件修改失败' : '文件修改完成')
  }

  if (eventType === 'mcp_tool_call_end') {
    return limit(failedEvent(payload, status) ? 'MCP 调用失败' : 'MCP 调用完成')
  }

  if (ACTIVE_SUMMARIES[eventType]) {
    return limit(ACTIVE_SUMMARIES[eventType])
  }

  const payloadKind = token(payload.kind)
  const namespace = token(payload.namespace) || token(payload.server)
  const toolName = token(payload.name) || token(payload.tool)
  const isMcp =
    payloadKind === 'mcp' ||
    namespace === 'mcp' ||
    toolName.startsWith('mcp__') ||
    eventType.startsWith('mcp__') ||
    outerType.startsWith('mcp__')

  if (isMcp) {
    return limit('正在调用 MCP 工具')
  }

  const isFunctionCall =
    eventType === 'function_call' ||
    eventType === 'custom_tool_call' ||
    eventType === 'local_shell_call' ||
    eventType === 'tool_call'

  if (isFunctionCall || eventType === 'response_item') {
    const summary = TOOL_SUMMARIES[toolName] ?? TOOL_SUMMARIES[eventType]
    if (summary) return limit(`正在${summary}`)
  }

  if (eventType === 'function_call_output' || eventType === 'custom_tool_call_output') {
    return '正在处理工具结果'
  }
  return null
}
