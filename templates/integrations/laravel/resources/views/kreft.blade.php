<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="{{ csrf_token() }}">
  <title>{{ $title ?? config('app.name', 'Laravel') }}</title>
  <script>window.__KREFT_ROUTES__={!! json_encode(\App\Support\Kreft::routes(), JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!};</script>
  <script src="{{ asset('js/kreftjs.js') }}?v={{ @filemtime(public_path('js/kreftjs.js')) ?: 1 }}"></script>
  <script src="{{ asset('js/kreft-bridge.js') }}?v={{ @filemtime(public_path('js/kreft-bridge.js')) ?: 1 }}" defer></script>
</head>
<body>
  <div wire:ignore data-kreft-page="1" data-kreft="{{ $src }}"><script type="application/json" data-kreft-props>{!! json_encode($props, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!}</script></div>
</body>
</html>
