# Agent benchmark: what it costs an AI agent to build the same app in Kreft, React and Vue

`bench/tokens/` counts the code of finished apps. This one measures the whole job: an AI coding agent (Claude Code, run
without a window) gets the same task in a fresh project of each framework, and its own report gives the tokens it used:
everything it read (the project, the docs, the build output) and everything it wrote, the turns, the time and the cost.

```bash
node bench/agent/run.js --dry-run     # set up the projects and show the command; no agent, nothing spent
node bench/agent/run.js --runs 3      # 3 runs per framework: spends tokens (each run stops at --max-budget-usd, 3 by default)
```

Options: `--frameworks kreft,react,vue,svelte`, `--model claude-opus-5-5`, `--effort high`, `--max-budget-usd 3`,
`--timeout-min 20`, `--claude /path/to/claude` (found by itself on the PATH or in the Claude desktop app), `--keep` to keep
the projects, `--task file` for another task. Results go to `bench/agent/results/<time>.json`, with a table at the end.

## The task

[TASK.md](TASK.md): a todo list with add, done, delete, three filters, a "2 left" line, kept in localStorage, with fixed
`data-testid` names so the result can be checked. The same text goes to every framework.

## How it is fair

- **The same start.** Each run gets a fresh copy of that framework's official starter: `kreft new app --js --no-auth`, and
  `create-vite` with the `react` or `vue` template, with its packages installed. Making the starters is not counted.
- **The same agent and limits.** Same model, effort and budget. Same allowed tools: read and edit files, run
  `npm run build`, and Kreft's own `kreft check` / `kreft map` (which only a Kreft project has). No package installs.
- **Nothing of the person running it.** Claude Code runs with `--safe-mode`, `--strict-mcp-config` and
  `--no-session-persistence`: no CLAUDE.md, skills, plugins, hooks, MCP servers or memory of the person's own reach any run.
  Safe mode also skips a project's CLAUDE.md, so the task says to read AGENTS.md if there is one: that line costs every
  framework the same, and only Kreft ships one.
- **Frameworks take turns** (Kreft, React, Vue, then again), so a slow or busy hour does not land on one of them.
- **Checked afterwards by the harness**, not taken from the agent: the build is run again, and the source is searched for
  the nine test ids.

## What it does not prove

A handful of runs is a sample: report the spread, not only the mean, and run more for anything you publish. The check is
the build and the test ids, not a click-through in a browser: open the kept projects (`--keep`) to look. The agent knows
React and Vue from its training and learns Kreft from AGENTS.md in the run, which is the real situation of a new framework.
