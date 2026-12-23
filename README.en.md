# Task Progress 1.2.2

<p align="center">
  <img src="docs/sidebar-preview.png" alt="Task Progress sidebar showing the task tree, phase progress and activity states (demo data)" width="440">
</p>

*Interface preview with demo data, not a real conversation.*

[![Node 24 CI](https://github.com/dancha0fan/codex-task-progress-public/actions/workflows/ci.yml/badge.svg)](https://github.com/dancha0fan/codex-task-progress-public/actions/workflows/ci.yml)

[中文](README.md)

Follow a local Codex conversation in the desktop sidebar. Expand tasks to see details and agent activity, or switch to 资源 for token usage. The panel is in Chinese. It reads local records and needs no separate API key.

## Install

Use Git, Node.js 24 on PATH and a Codex CLI with plugin commands. The desktop app must support MCP Apps thread entries and share the CLI's Codex home. Use a trusted workspace. Check `codex plugin marketplace list` for a conflicting progress-local entry first. Run each command separately and stop on error.

The commands work in PowerShell, bash and zsh. Native desktop behavior has been tested in Windows; compatibility with the macOS/Linux client still needs verification.

```sh
git clone https://github.com/dancha0fan/codex-task-progress-public.git codex-task-progress
cd codex-task-progress
node build.mjs
codex plugin marketplace add ./dist/progress-local
codex plugin add task-progress@progress-local
codex plugin list -m progress-local --json
```

Check for version 1.2.2 with installed and enabled both true. Keep the checkout in place. The marketplace points to the build directory.

Open a local conversation, click **+** in the right tab bar and select **任务进度**. Check More tools if needed. Ask Codex to create a plan and update it as work progresses. If the panel is blank, check Node and plugin status, reopen the panel, then restart Codex after active work finishes. A stale host may need a new conversation.

## Update

Close the panel and run these commands in the original checkout. Building replaces dist/progress-local. If moving the checkout, remove the old registration first and register the new location.

```sh
git pull --ff-only
node build.mjs
codex plugin remove task-progress@progress-local
codex plugin add task-progress@progress-local
codex plugin list -m progress-local --json
```

## Uninstall

Remove the plugin and its dedicated marketplace. This leaves the checkout, conversations and plans intact.

```sh
codex plugin remove task-progress@progress-local
codex plugin marketplace remove progress-local
```

## Plans and limits

The panel checks these sources in order on each refresh, roughly every two seconds while visible.

1. `<CODEX_HOME>/task-progress/plans/<threadId>.json` (default home is `~/.codex`)
2. `.codex/task-plan.json` under the conversation working directory
3. Current turn's native `update_plan`
4. Current turn's `spawn_agent` assignments

Optional plan file

```json
{"title":"Release","tasks":[{"id":"qa","phase":"Checks","title":"Run tests","status":"in_progress","activity":"verify"}]}
```

Use pending, in_progress, completed, failed, waiting or interrupted. Only explicit completions count. A previous native plan may appear for reference without contributing to this turn. Brief animations can fall between refreshes. Reported token totals include cached input and do not indicate cost.

The stdio server trusts host thread metadata and reads state_5.sqlite and session records for the current thread and descendants. Storage formats can change. Plans, paths and agent names may be private. Redact screenshots and never attach raw sessions or databases to issues.

## Development and license

Run `node --test tests/*.test.mjs` and `node build.mjs`. Windows, Node 24.12.0 and CLI 0.180.0 were used for installation and service checks. Chrome tests used a simulated host. Native desktop menu availability and restart behavior for 1.2.2 remain unverified.

[MIT](LICENSE). The plugin uses built-in Node modules, browser APIs and inline SVG animations. No third-party runtime packages are bundled. Git, Node and Codex are installed separately under their own terms.
