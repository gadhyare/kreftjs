" Vim syntax file
" Language: Kreft (.kreft component files)
" A .kreft file is the component's script at the top, then <view> (HTML), then <style> (CSS).
" The keywords are the ones the .kreft parser knows (keywordRe in kreftjs.js); test/editors.test.js checks that this
" file, the VS Code grammar and the Sublime syntax all know every one of them.

if exists('b:current_syntax')
  finish
endif

runtime! syntax/html.vim
unlet! b:current_syntax
" the script at the top decides how the rest is read, so always start from the top (the files are small)
syntax sync fromstart

" ---------------------------------------------------------------- the script at the top
" JavaScript, until the first <view>, <style> or <script> at the start of a line (none when the file starts with one)
syntax region kreftScript start=/\%^\%(\_s*<\%(view\|style\|script\)\>\)\@!/ end=/^\ze\s*<\%(view\|style\|script\)\>/ contains=@htmlJavaScript,htmlComment,kreftKeyword,kreftName,kreftLifecycle,kreftHeadWord

" state count = 0, action add() { }, layout app, title 'Home', on ready { }, every 30 seconds { } ...
syntax match kreftKeyword /^\s*\zs\%(layout\|title\|middleware\|import\|prop\|state\|saved\|session\|secure\|query\|derive\|derived\|action\|load\|every\|after\|watch\|when\|on\|event\|use\|shared\|share\|receive\|interface\|type\)\ze\s\+[^ \t=(.]/ contained containedin=javaScript
" receive mut cart: a borrow that may change what it receives
syntax match kreftKeyword /\%(^\s*receive\s\+\)\@<=mut\ze\s\+[A-Za-z_$]/ contained containedin=javaScript
syntax match kreftName /\%(^\s*receive\s\+mut\s\+\)\@<=[A-Za-z_$][A-Za-z0-9_$]*/ contained containedin=javaScript
" the name after state, prop, action ...: state count = 0
syntax match kreftName /\%(^\s*\%(prop\|state\|saved\|session\|secure\|query\|derive\|derived\|load\|use\|shared\|share\|receive\|event\|action\|interface\|type\)\s\+\)\@<=[A-Za-z_$][A-Za-z0-9_$]*/ contained containedin=javaScript
" on ready { }, on destroy { }
syntax match kreftLifecycle /\%(^\s*on\s\+\)\@<=\%(start\|ready\|update\|show\|hide\|destroyed\|destroy\)\>/ contained containedin=javaScript
" watch query after 300ms, at most 2 seconds { }
syntax match kreftHeadWord /\%(^\s*watch\>.*\)\@<=\<\%(after\|at\s\+most\)\>/ contained containedin=javaScript

" ---------------------------------------------------------------- <view>
" the HTML regions that hold text (the rest of the text is at the top level)
let s:text = 'htmlBold,htmlBoldUnderline,htmlBoldItalic,htmlBoldUnderlineItalic,htmlBoldItalicUnderline,htmlUnderline,htmlUnderlineBold,htmlUnderlineItalic,htmlUnderlineBoldItalic,htmlUnderlineItalicBold,htmlItalic,htmlItalicBold,htmlItalicUnderline,htmlItalicBoldUnderline,htmlItalicUnderlineBold,htmlStrike,htmlLink,htmlH1,htmlH2,htmlH3,htmlH4,htmlH5,htmlH6,htmlTitle,htmlHead'

" {count}, {user.name}: JavaScript in braces; \{ and \} are braces as text
syntax match kreftEscape /\\[{}]/
execute 'syntax match kreftEscape /\\[{}]/ contained containedin=' . s:text
syntax region kreftNest matchgroup=kreftBrace start=/{/ end=/}/ contained contains=kreftNest,@htmlJavaScript
syntax region kreftInterp matchgroup=kreftBrace start=/\\\@<!{/ end=/}/ contains=kreftNest,@htmlJavaScript
execute 'syntax region kreftInterp matchgroup=kreftBrace start=/\\\@<!{/ end=/}/ contained contains=kreftNest,@htmlJavaScript containedin=' . s:text
" {for item in items} {empty} {/for}, {if a} {elif b} {else} {/if}
syntax match kreftBlock /{\s*\/\?\%(for\|empty\|if\|elif\|else\)\>[^}]*}/ contains=kreftBlockWord
execute 'syntax match kreftBlock /{\s*\/\?\%(for\|empty\|if\|elif\|else\)\>[^}]*}/ contained contains=kreftBlockWord containedin=' . s:text
syntax match kreftBlockWord /\<\%(in\|of\|key\|animate\)\>/ contained

" k-if={ready}, @click={save}, class={name}: the value in braces is JavaScript (it may hold spaces and >)
syntax region kreftAttrExpr matchgroup=kreftBrace start=/=\s*{/ end=/}/ contained containedin=htmlTag contains=kreftNest,@htmlJavaScript
" k-if, k-slot:footer, @click.prevent, :value
syntax match kreftDirective /\<[ks]-[a-z-]\+\%(:[a-zA-Z0-9_-]\+\)\?\|@[a-z][a-zA-Z0-9_.:-]*\|\s\zs:[a-z][a-zA-Z0-9_.-]*/ contained containedin=htmlTag

" <view>, and the Kreft, Edge UI and app components: <kreft-link>, <edge-button>, <Card>
syntax match kreftSection /\<view\>/ contained
syntax match kreftComponent /\<\%(kreft\|edge\)-[-a-z0-9]*\>\|\<\u[A-Za-z0-9_]*\>/ contained
syntax cluster htmlTagNameCluster add=kreftSection,kreftComponent

highlight default link kreftKeyword Keyword
highlight default link kreftName Identifier
highlight default link kreftLifecycle Function
highlight default link kreftHeadWord Keyword
highlight default link kreftBrace Special
highlight default link kreftEscape SpecialChar
highlight default link kreftBlock PreProc
highlight default link kreftBlockWord Keyword
highlight default link kreftDirective Special
highlight default link kreftSection Statement
highlight default link kreftComponent Type

let b:current_syntax = 'kreft'
