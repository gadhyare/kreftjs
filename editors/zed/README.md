# Kreft for Zed

[Kreft](https://kreftjs.com) · [Documentation](https://kreftjs.com/docs) · [Source](https://github.com/gadhyare/kreftjs)

Highlighting for `.kreft` (and legacy `.kreftjs`) component files: markup, `k-*` / `@event` / `:bind`
attributes, `<edge-*>` / `<kreft-*>` / component tags, the script at the top of the file and `<script>` blocks
(JavaScript), and `<style>` (CSS). Emmet is built in.

## Install (dev extension)

1. Open Zed, run **zed: install dev extension** from the command palette.
2. Select this folder (`editors/zed`).

Zed downloads the tree-sitter HTML grammar and compiles it, so Rust (via `rustup`) must be installed.

As a file: `kreft editor zed --download` writes a zip; unzip it and pick the `kreft-zed` folder.

## Emmet

The extension starts the Emmet language server for `.kreft` files by itself (Zed downloads it with npm the first
time, so the first file needs the internet). You do not need the separate Emmet extension or any setting.

- in `<view>`: type `ul>li.item*3` and accept the completion
- in `<style>`: CSS abbreviations such as `m10`, `df`, `bgc`

To turn it off, add this to Zed's `settings.json`:

```json
"languages": { "Kreft": { "language_servers": ["!kreft-emmet"] } }
```

## Limits

This reuses Zed's HTML grammar, which sees the script at the top and the text in `<view>` as plain text. The script
is handed to JavaScript, so its strings, numbers, calls and `import` are colored, but the Kreft keywords (`state`,
`action`, `on ready`...) get no color of their own, and `{if}` / `{for}` blocks and `{expr}` in the markup are not
colored. That needs a tree-sitter grammar for Kreft (tree-sitter-kreft), which does not exist yet. VS Code, Sublime
Text and Vim color all of it.

`{ }` pairs are closed and matched by Zed itself (`config.toml`), not by the grammar: to the HTML grammar they are text.
