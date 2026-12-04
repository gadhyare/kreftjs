(tag_name) @tag
(erroneous_end_tag_name) @tag.error
(doctype) @constant
(attribute_name) @attribute
(attribute_value) @string
(quoted_attribute_value) @string
(comment) @comment

; Kreft directives and bindings: k-if, k-slot:footer, @click, :value ...
((attribute_name) @keyword
  (#match? @keyword "^(k-|@|:|scoped$)"))

; <view>, <layout> blocks
((tag_name) @keyword
  (#match? @keyword "^(view|layout)$"))

; Built-in Kreft, Edge UI, and custom component tags (<kreft-link>, <edge-button>, <Card>)
((tag_name) @type
  (#match? @type "^(kreft-|edge-|[A-Z])"))

"=" @punctuation.delimiter
[ "<" ">" "</" "/>" ] @punctuation.bracket
