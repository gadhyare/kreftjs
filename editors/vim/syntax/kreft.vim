" Vim syntax file
" Language: Kreft (.kreft component files)
" A .kreft file is HTML (<view>, <style>, <script>) with the component's script at the top.

if exists('b:current_syntax')
  finish
endif

runtime! syntax/html.vim
unlet! b:current_syntax

" state count = 0, action add() { }, layout app, title 'Home', middleware auth ...
syntax match kreftKeyword /^\s*\zs\%(layout\|title\|middleware\|prop\|state\|saved\|session\|secure\|query\|derive\|derived\|action\|load\|every\|after\|watch\|when\|on\|event\|use\|shared\|share\|receive\|interface\|type\)\>/ containedin=ALLBUT,htmlComment,htmlString,javaScriptStringS,javaScriptStringD
" k-if, k-slot:footer, @click.prevent, :value
syntax match kreftDirective /\<k-[a-z-]\+\%(:[a-zA-Z0-9_-]\+\)\?\|@[a-z][a-zA-Z0-9_.:-]*\|:[a-z][a-zA-Z0-9_.-]*/ contained containedin=htmlTag
" {for item in items} {empty} {/for}, {if a} {elif b} {else} {/if}
syntax match kreftBlock /{\s*\/\?\%(for\|empty\|if\|elif\|else\)\>[^}]*}/ containedin=htmlTop

highlight default link kreftKeyword Keyword
highlight default link kreftDirective Special
highlight default link kreftBlock PreProc

let b:current_syntax = 'kreft'
