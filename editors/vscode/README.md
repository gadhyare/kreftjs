# Kreft for VS Code

Language support for [Kreft](https://kreftjs.com) `.kreft` component files. Documentation: [kreftjs.com/docs](https://kreftjs.com/docs) · Source: [GitHub](https://github.com/gadhyare/kreftjs).

## Features

- **Syntax colors** for `<view>`, `<style>` and `<script>` blocks, with HTML, CSS and JavaScript embedded, and for
  everything Kreft adds: every keyword (`state`, `derive`, `action`, `secure`, `on ready`, `every 30 seconds`, `layout`,
  `title`, `middleware`...), `{if}` / `{for}` blocks, `{ }` expressions, `k-*`, `@event` and `:bind` attributes with the
  JavaScript in `={ }`, and `<edge-*>`, `<kreft-*>` and component tags.
- **Formatting**: format a `.kreft` file with *Format Document* (Shift+Alt+F).
- **Snippets**: type `kreftjs` in an empty `.kreft` file for a starter component, or `state`, `action`, `for`, `kreft-wait` and more.
- **Emmet**: `ul>li.item*3` then Tab in `<view>`, and CSS abbreviations (`m10`, `df`, `bgc`) in `<style>`.
- **Editing helpers**: bracket matching, auto-closing pairs, line comments (Ctrl+/), folding for `<view>` / `<style>`,
  and indentation after `{if}` / `{for}` lines.

Files with the older `.kreftjs` extension get the same support.

## Install

Search for **Kreft** in the Extensions view, or from a Kreft project run:

```bash
kreftjs vscode
```

Then restart VS Code.

Or get the extension as a file and install it from *Extensions > ... > Install from VSIX...*:

```bash
kreft editor vscode --download
```

The same extension works in editors built on VS Code: **Antigravity**, Cursor, Windsurf, VSCodium, Kiro and Trae.
`kreft vscode` installs it in each one it finds on your computer (the folders `~/.antigravity-ide`, `~/.cursor`,
`~/.windsurf`...). Restart the editor afterwards.

These editors search [Open VSX](https://open-vsx.org), not the VS Code Marketplace, and Kreft is not on Open VSX yet,
so their Extensions view does not find it. Use `kreft vscode`, or the `.vsix` above with *Install from VSIX...* or the
editor's command:

```bash
antigravity-ide --install-extension kreft-vscode-2.6.0.vsix
cursor --install-extension kreft-vscode-2.6.0.vsix
windsurf --install-extension kreft-vscode-2.6.0.vsix
```

The extension in your editor does not update itself: after you update Kreft, run `kreft vscode` again.

## Emmet

Emmet is on for `.kreft` files as soon as the extension is installed. If you already have your own
`emmet.includeLanguages` setting, the extension asks once and adds this line to it:

```json
"emmet.includeLanguages": { "kreftjs": "html" }
```

To expand with Tab, also set `"emmet.triggerExpansionOnTab": true`.

## License

Elastic License 2.0. See [LICENSE](LICENSE).
