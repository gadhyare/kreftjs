" Kreft component files: the HTML settings, two spaces, and Emmet.

if exists('b:did_ftplugin')
  finish
endif

runtime! ftplugin/html.vim ftplugin/html_*.vim ftplugin/html/*.vim
let b:did_ftplugin = 1

setlocal shiftwidth=2 softtabstop=2 expandtab
setlocal commentstring=<!--\ %s\ -->

" % (the matchit plugin) jumps between {if} {elif} {else} {/if} and {for} {empty} {/for}, as it does between tags
let b:match_words = (exists('b:match_words') ? b:match_words . ',' : '')
      \ . '{\s*if\>:{\s*elif\>:{\s*else\s*}:{\s*/if\s*},{\s*for\>:{\s*empty\s*}:{\s*/for\s*}'

" emmet-vim: .kreft files expand like HTML; inside <style> it switches to CSS by itself.
if !exists('g:user_emmet_settings')
  let g:user_emmet_settings = {}
endif
if !has_key(g:user_emmet_settings, 'kreft')
  let g:user_emmet_settings.kreft = {'extends': 'html'}
endif
if exists(':EmmetInstall') == 2
  silent! EmmetInstall
endif
