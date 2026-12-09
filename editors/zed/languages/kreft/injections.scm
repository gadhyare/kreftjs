; The component's script at the top of the file (the text before <view>) is JavaScript.
; Kreft's own words (state, action, on ready ...) have no color of their own here: the HTML grammar cannot split a
; text into words. See "Limits" in editors/zed/README.md.
((document
  (text) @injection.content)
  (#set! injection.language "javascript")
  (#set! injection.combined))

((script_element
  (raw_text) @injection.content)
  (#set! injection.language "javascript"))

((script_element
  (start_tag
    (attribute
      (attribute_name) @_attr
      (quoted_attribute_value (attribute_value) @_lang)))
  (raw_text) @injection.content)
  (#eq? @_attr "lang")
  (#match? @_lang "^(ts|typescript)$")
  (#set! injection.language "typescript"))

((style_element
  (raw_text) @injection.content)
  (#set! injection.language "css"))

; Inline handlers and bindings are JavaScript expressions
((attribute
  (attribute_name) @_name
  (quoted_attribute_value (attribute_value) @injection.content))
  (#match? @_name "^(k-|@|:)")
  (#set! injection.language "javascript"))
