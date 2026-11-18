# Tokens: the same apps in Kreft, React, Vue and Svelte

How much code an AI agent writes, and reads back, for the same five small apps. Fewer tokens means a cheaper and faster
agent, and less room for mistakes.

```bash
node bench/tokens/count.js          # the table
node bench/tokens/count.js --json   # the numbers
```

## The result

| App | Kreft | React | Vue | Svelte |
|---|---:|---:|---:|---:|
| counter | 45 | 76 | 76 | 56 |
| todos | 199 | 328 | 242 | 227 |
| search | 165 | 391 | 280 | 335 |
| refresh | 76 | 157 | 141 | 112 |
| shared | 76 | 125 | 109 | 121 |
| **Total** | **561** | **1077** | **848** | **851** |

React takes 1.92 times Kreft's code tokens, Vue 1.51 times and Svelte 1.52 times.

## The apps

1. **counter**: a count and its double.
2. **todos**: add, tick, remove, how many are left, and a line when the list is empty.
3. **search**: posts from the server with loading, an error and a retry button, and a search box that asks again once the
   typing has stopped for 300 ms.
4. **refresh**: numbers from the server, loaded again every 30 seconds, stopping when the component goes.
5. **shared**: a layout that shares a theme with a button inside it, which changes it.

## How it is fair

- Each version is written the way that framework's own documentation writes it (React function components and hooks,
  Vue 3 `<script setup>`, Svelte 5 runes), with no extra library on any side (no React Query, no VueUse), since an agent
  starting a project uses what the framework gives.
- Each version does the same work, including the cleanup (a timer cleared, a request cancelled) that Kreft does by itself.
- The Kreft versions are checked: `kreft check` finds no problem, and the test suite mounts each one and uses it.

## What is counted

**Code tokens**: names, numbers, strings, operators and brackets, the way a parser splits code, comments left out. This is a
close stand-in for what a model reads; no model company's tokenizer is used, so anyone can check the numbers. The table also
gives lines and an estimate of model tokens (characters / 4).

## What it does not show

These are small components. A whole app also has routes, a backend and a database, and the reading an agent does to find its
way around a project (for that, see `kreft map --json`). A test with real agents building the same app in each framework
would measure the whole cost; this is the first step.
