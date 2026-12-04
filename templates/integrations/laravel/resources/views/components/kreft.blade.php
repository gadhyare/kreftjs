@props(['is' => null])
@once
  <script src="{{ asset('js/kreftjs.js') }}?v={{ @filemtime(public_path('js/kreftjs.js')) ?: 1 }}"></script>
  <script src="{{ asset('js/kreft-bridge.js') }}?v={{ @filemtime(public_path('js/kreft-bridge.js')) ?: 1 }}" defer></script>
@endonce
@php
  $src = $is ? (str_ends_with($is, '.kreft') ? $is : '/kreft/' . ltrim($is, '/') . '.kreft') : null;
  $props = $attributes->except(['class', 'id', 'style'])->getAttributes();
  $inline = str_replace('</script>', '<\/script>', trim((string) $slot));
  $jsonProps = json_encode($props, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE);
@endphp
@if($src)
<div wire:ignore {{ $attributes->only(['class', 'id', 'style']) }} data-kreft="{{ $src }}"><script type="application/json" data-kreft-props>{!! $jsonProps !!}</script></div>
@else
<div wire:ignore {{ $attributes->only(['class', 'id', 'style']) }} data-kreft-inline="1"><script type="application/json" data-kreft-props>{!! $jsonProps !!}</script><script type="text/kreft">{!! $inline !!}</script></div>
@endif
