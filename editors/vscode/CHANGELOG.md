# Changelog

## 2.6.0
- Every `.kreft` keyword is colored, the same as in the other Kreft editor plugins: `layout` with a comment after it, `on destroyed`.
- `k-*`, `@event` and `:bind` attributes, and the JavaScript in `={ }`, are colored on HTML tags too (`<div k-if={ready}>`), not only on components.
- `{if}`, `{elif}`, `{else}`, `{for}` and `{empty}` lines indent the next line; `{/if}` and `{/for}` outdent.
- `<` and `>` are no longer bracket pairs, so `=>` and `a > b` are not marked as unmatched brackets.

## 2.5.0
- Syntax highlighting for `title`, `middleware`, `derived`, TypeScript `type`/`interface` declarations, `:prop` bindings, `k-slot:name`, and fixed `@event` attribute matching.
- Formatter support for `{if}` / `{elif}` / `{else}` / `{/if}` blocks and `shared`, `derived`, `receive`, `every`, `after` declarations.
- New snippets: `shared`, `receive`, `if`, `every`, `after`, `watch-after`, `title`, `middleware`, `kreft-link`, `kreft-portal`, and updated `pipe` list.
- Folding support for `<script>` blocks alongside `<view>` and `<style>`.

## 2.4.0
- Emmet abbreviations in `.kreft` files: HTML in `<view>` (`ul>li*3`), CSS in `<style>` (`m10`, `df`).

## 2.3.0
- Syntax colors for `.kreft` (and legacy `.kreftjs`) files, including embedded HTML, CSS and JavaScript.
- Bracket matching, auto-closing pairs, comments (Ctrl+/) and folding for `<view>` and `<style>`.
- Document formatter and snippets (`kreftjs`, `state`, `action`, `for`, `kreft-wait`, ...).
