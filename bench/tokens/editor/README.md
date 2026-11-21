# The same code editor in three frameworks

A small but complete code editor: a monospace textarea with line numbers, a language
selector, Save (localStorage), Download, Reset, character/line counts, and a dark/light
theme toggle.

- `kreft/` — Kreft 0.0.82-beta: one page, a runtime route file and a tiny boot page.
- `next/` — Next.js App Router: a client page and two stylesheets.
- `nuxt/` — Nuxt: one root `app.vue`, one stylesheet and `nuxt.config.js`.

They implement the same controls and behavior. Run the counter:

```bash
node bench/tokens/editor/count.js
node bench/tokens/editor/count.js --json
```

## Result (Kreft 0.0.82-beta)

| Part | Kreft | Next.js | Nuxt |
|---|---:|---:|---:|
| page | 1,236 | 723 | 632 |
| styles | 183 | 840 | 841 |
| config | 144 | 0 | 33 |
| **Code tokens** | **1,563** | **1,563** | **1,506** |
| Files | 5 | 4 | 3 |
| Lines | 90 | 92 | 89 |
| Model tokens (estimate: characters / 4) | 1,307 | 1,291 | 1,237 |

**Kreft and Next.js tie at 1,563 code tokens; Nuxt uses 57 fewer (3.6%).** By the rougher
model-token estimate, Kreft is 16 tokens above Next.js and Nuxt is lowest. The CSS dominates this
small app, so the difference is not meaningful: no framework wins by a useful margin.

The `page`/`styles` split is not apples-to-apples: Kreft keeps its component CSS inside
`pages/Editor.kreft`, so those styles are counted under `page`; compare the **Total**, not the parts.

**Checked:** the Kreft version was run in a Kreft 0.0.82-beta project and in a browser (edit, line
numbers, language, save, download, reset, theme). The Next.js 15.5.29 version passed `next build`;
the Nuxt 4 version passed `nuxt build`. The runtime and framework packages are not counted, on any
side; only the app source is.
