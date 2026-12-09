; Only tokens of the HTML grammar can be named here: { } is text to it, so Zed pairs braces by itself (config.toml).
("<" @open "/>" @close)
("</" @open ">" @close)
("<" @open ">" @close)
("\"" @open "\"" @close)
((element (start_tag) @open (end_tag) @close) (#set! newline.only))
