# Task Progress · 任务进度 1.2.2

<p align="center">
  <img src="docs/sidebar-preview.png" alt="任务进度侧栏：任务树、阶段进度、执行中和完成状态（示例数据）" width="440">
</p>

*界面预览，使用示例数据，不包含真实会话。*

[![Node 24 CI](https://github.com/dancha0fan/codex-task-progress-public/actions/workflows/ci.yml/badge.svg)](https://github.com/dancha0fan/codex-task-progress-public/actions/workflows/ci.yml)

[English](README.en.md)

在 Codex 桌面端的右侧栏查看本地会话的任务树、执行动效和资源用量。只读，不需要 API Key。界面为中文。

## 安装

需要 Git、Node.js 24 和支持插件命令的 Codex CLI。桌面端需支持 MCP Apps 会话入口，并与 CLI 共用同一 Codex 数据目录。请在可信的本地工作区使用。先用 `codex plugin marketplace list` 确认没有同名市场。逐行运行，出错时停下。

下面的命令适用于 PowerShell、bash 和 zsh；插件原生桌面体验以已验证的 Windows 环境为准，macOS/Linux 客户端兼容性仍需实测。

```sh
git clone https://github.com/dancha0fan/codex-task-progress-public.git codex-task-progress
cd codex-task-progress
node build.mjs
codex plugin marketplace add ./dist/progress-local
codex plugin add task-progress@progress-local
codex plugin list -m progress-local --json
```

确认 installed 和 enabled 均为 true，版本为 1.2.2。保留源码目录，市场直接引用构建结果。打开本地对话，在右侧标签栏点「＋」→「任务进度」，也可在更多工具里查找。请 Codex 创建并更新任务计划，展开任务查看详情。

## 更新与卸载

等当前任务结束，关闭面板。在原仓库目录更新。构建会重建 dist/progress-local，勿在其中保存自己的文件。若换了目录，先按卸载步骤移除旧市场，再从新目录注册。

```sh
git pull --ff-only
node build.mjs
codex plugin remove task-progress@progress-local
codex plugin add task-progress@progress-local
codex plugin list -m progress-local --json
```

卸载插件及其专用市场，保留会话、计划和源码。

```sh
codex plugin remove task-progress@progress-local
codex plugin marketplace remove progress-local
```

## 任务计划数据

面板按任务而不是按子代理统计进度。进度只计算明确标记为完成的任务，不按运行时间估算。任务来源按以下优先级读取：

1. 当前会话专属计划：`<CODEX_HOME>/task-progress/plans/<threadId>.json`（默认目录 `~/.codex`）
2. 当前工作区计划：`<会话 cwd>\.codex\task-plan.json`
3. 当前轮次的原生 `update_plan` 事件
4. 当前轮次的 `spawn_agent` 派发记录（从任务简报首句提取名称）

计划文件示例：

```json
{
  "title": "任务进度看板改版",
  "updatedAt": "2026-12-22T10:00:00+08:00",
  "tasks": [
    {
      "id": "scope",
      "phase": "需求与方案",
      "title": "明确看板展示范围",
      "status": "completed",
      "summary": "只展示当前目标下的任务",
      "acceptance": "切换目标后不混入旧任务",
      "activity": "verify",
      "agents": []
    }
  ]
}
```

`status` 支持 `pending`、`in_progress`、`completed`、`failed`、`waiting`、`interrupted`。`phase` 用于分组，`agents` 可填子代理线程 ID 或昵称；`activity` 可选 `search`、`read`、`terminal`、`verify`。计划文件每次查询都会重新读取，面板可见时约每两秒自动刷新。计划文件不存在时自动回退到原生计划和子代理派发记录。

## 使用

- 任务树按目标、阶段和任务展示，总进度只数已完成项。点开任务查看摘要、验收条件和关联执行者。没有可读计划时显示空状态，不把历史子代理列表伪装成任务计划。
- 检索、阅读、执行命令、核查分别显示放大镜、翻书、终端和扫描文档。无法判断动作时显示灰色细环。两次刷新之间完成的短动作可能看不到。任务完成时对勾、计数与进度条联动，首次加载不回放。已完成表示该轮返回，不代表代码已通过验收。工作摘要只描述工具活动，不展示命令、推理或对话全文。
- 资源页仍汇总当前线程及子线程各自最后一次上报的累计 Token，包含缓存输入，不能据此计算费用。百分比是最近输入占模型窗口的比例。缺失显示为横线。
- 可见时约每两秒查询一次。面板隐藏时不发起新查询。本轮没有任务时，最近一次原生计划只在历史区域显示步骤，不沿用执行状态和完成率。请在原会话要求 Codex 继续并更新任务计划。新计划出现后历史提示会让位给本轮任务。

### 原会话排查

- 「＋」和更多工具里都找不到入口时，先检查插件是否启用、市场是否指向预期构建。用 `codex plugin list -m progress-local --json` 核对版本。缺少注册时，在核实过的市场执行下文的添加命令，再加载原会话。插件未加载时无法自行注册入口。
- 「未能显示」或空白时，核对安装副本中的 mcp.json、server.mjs 和 ui/panel.html 是否齐全，以及 Node 24 是否可用。关闭面板，在同一会话重新打开。若宿主仍沿用旧服务，等执行结束后正常退出并重开客户端，再回到原会话。桌面菜单恢复效果尚待实测。
- 「未连接」表示初始化或首次快照失败。「更新中断」表示当前展示上次成功的结果。无法核验本地记录时，请确认当前是本地会话且记录可用，不要手工传入会话标识或改写历史。

## 本地数据

[OpenAI thread 入口](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#thread-entrypoint) → [MCP Apps](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx) → stdio → 本地只读 SQLite 与执行记录。没有公网端口、远端存储、常驻调度器或自动写入钩子。

服务只接受宿主调用元数据中的 threadId，不接受从工具参数指定会话。用本机 state_5.sqlite 的 threads 和 thread_spawn_edges 限定当前树，并与会话记录头核对。会话计划文本和代理昵称仅用于本地展示。自定义 stdio 客户端可自行构造元数据，此工具依赖可信本机宿主。数据库、rollout 格式是版本相关实现，若升级后格式改变需要复验。已在 Windows、Node 24.12.0、CLI 0.180.0 验证安装与服务。Chrome 验证使用模拟宿主。1.2.2 在原生桌面端的菜单和重启恢复尚待验证。

工作区计划、步骤、代理昵称和工作目录可能含敏感信息。分享截图或诊断信息前请脱敏，勿上传数据库或会话记录。

## 开发

使用 Node.js 24，无需安装 npm 依赖。在项目根目录运行

```sh
node --test tests/*.test.mjs
node build.mjs
```

构建脚本将 ui/template.html、ui/motion.js 和 ui/app.js 合并成面板，并生成本地市场 dist/progress-local。构建只写入本仓库，不注册市场或更新已安装的插件。

## 许可

[MIT](LICENSE)。运行时仅使用 Node.js 内置模块和浏览器原生接口。图标和动效内联，无第三方运行时包。Codex、Node.js 和 Git 由用户另行安装，遵循各自许可。
