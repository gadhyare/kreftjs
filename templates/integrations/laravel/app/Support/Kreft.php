<?php

namespace App\Support;

// Next-gen Inertia-style pure .kreft renderer for Laravel (zero Composer deps, zero build step):
//   return Kreft::render('Users', [
//       'users' => User::latest()->get(),
//       'stats' => Kreft::defer(fn () => Analytics::heavy()),
//       'feed'  => Kreft::merge(fn () => Post::paginate(10)->items()),
//   ], 'Users');
class Kreft
{
    protected static array $shared = [];

    public static function share(string|array $key, mixed $value = null): void
    {
        if (is_array($key)) {
            self::$shared = array_merge(self::$shared, $key);
            return;
        }
        self::$shared[$key] = $value;
    }

    public static function flushShared(): void
    {
        self::$shared = [];
    }

    // Deferred prop: skipped on initial render, loaded automatically in background by kreft-bridge.js
    public static function defer(callable $callback): array
    {
        return ['__kreft_prop' => 'defer', 'fn' => $callback];
    }

    // Lazy prop: evaluated ONLY when explicitly requested via kreft.reload({ only: ['key'] })
    public static function lazy(callable $callback): array
    {
        return ['__kreft_prop' => 'lazy', 'fn' => $callback];
    }

    // Merge prop: appends array items on partial reload / pagination (infinite scroll)
    public static function merge(mixed $value): array
    {
        return ['__kreft_prop' => 'merge', 'value' => $value];
    }

    public static function location(string $url)
    {
        $clean = trim(str_replace(["\r", "\n"], '', $url));
        if (!str_starts_with($clean, '/') && !preg_match('/^https?:\/\//i', $clean)) {
            throw new \InvalidArgumentException('Kreft::location() only allows relative / paths or http(s) URLs.');
        }
        if (request()->header('X-Kreft') === 'true') {
            return response('', 409)->header('X-Kreft-Location', $clean);
        }
        return redirect()->away($clean);
    }

    // Export named Laravel routes for kreft.route('users.update', id) & kreft.call('users.store', data)
    public static function routes(): array
    {
        if (!class_exists(\Illuminate\Support\Facades\Route::class)) {
            return [];
        }
        $out = [];
        $skip = ['ignition.', 'sanctum.', 'livewire.', 'default-livewire.', 'boost.', 'debugbar.', 'horizon.', 'telescope.', 'storage.local'];
        foreach (\Illuminate\Support\Facades\Route::getRoutes()->getRoutesByName() as $name => $route) {
            if ($route->getActionName() === 'Closure') {
                continue;
            }
            foreach ($skip as $prefix) {
                if (str_starts_with($name, $prefix)) {
                    continue 2;
                }
            }
            $out[$name] = [
                'uri' => '/' . ltrim($route->uri(), '/'),
                'methods' => array_values(array_diff($route->methods(), ['HEAD'])),
            ];
        }
        return $out;
    }

    // Evaluate Laravel Gates/Policies cleanly: Kreft::can(['create' => User::class, 'delete' => ['delete', $user]])
    public static function can(array $abilities): array
    {
        if (!class_exists(\Illuminate\Support\Facades\Gate::class)) {
            return [];
        }
        $result = [];
        foreach ($abilities as $key => $spec) {
            if (is_array($spec)) {
                $result[$key] = \Illuminate\Support\Facades\Gate::allows($spec[0], array_slice($spec, 1));
            } else {
                $result[$key] = \Illuminate\Support\Facades\Gate::allows($key, $spec);
            }
        }
        return $result;
    }

    public static function render(string $component, array $props = [], ?string $title = null)
    {
        $cleanComp = str_replace('\\', '/', trim($component));
        if (str_contains($cleanComp, '..') || preg_match('/^[a-z][a-z0-9+.-]*:/i', $cleanComp)) {
            throw new \InvalidArgumentException('Invalid Kreft component path: ' . $component);
        }
        $src = str_ends_with($cleanComp, '.kreft')
            ? '/' . ltrim($cleanComp, '/')
            : '/kreft/' . ltrim($cleanComp, '/') . '.kreft';

        $isKreft = request()->header('X-Kreft') === 'true';
        $onlyRaw = request()->header('X-Kreft-Partial-Data');
        $exceptRaw = request()->header('X-Kreft-Partial-Except');
        $only = $onlyRaw ? array_filter(array_map('trim', explode(',', $onlyRaw))) : null;
        $except = $exceptRaw ? array_filter(array_map('trim', explode(',', $exceptRaw))) : null;
        $isPartial = $isKreft && ($only !== null || $except !== null);

        $all = array_merge(self::$shared, $props);
        if (!array_key_exists('flash', $all) && function_exists('session')) {
            $flash = array_filter([
                'success' => session('success'),
                'error' => session('error'),
                'status' => session('status'),
            ], fn ($v) => $v !== null);
            if (!empty($flash)) {
                $all['flash'] = $flash;
            }
        }

        $resolved = [];
        $deferred = [];
        $mergeKeys = [];

        foreach ($all as $k => $v) {
            if ($only !== null && !in_array($k, $only, true)) {
                continue;
            }
            if ($except !== null && in_array($k, $except, true)) {
                continue;
            }
            $marker = is_array($v) && isset($v['__kreft_prop']) ? $v['__kreft_prop'] : null;
            if ($marker === 'lazy') {
                if (!$isPartial || $only === null || !in_array($k, $only, true)) {
                    continue;
                }
                $resolved[$k] = ($v['fn'])();
                continue;
            }
            if ($marker === 'defer') {
                if (!$isPartial) {
                    $deferred[] = $k;
                    $resolved[$k] = null;
                    continue;
                }
                $resolved[$k] = ($v['fn'])();
                continue;
            }
            if ($marker === 'merge') {
                $mergeKeys[] = $k;
                $val = $v['value'];
                $resolved[$k] = $val instanceof \Closure ? $val() : $val;
                continue;
            }
            $resolved[$k] = $v instanceof \Closure ? $v() : $v;
        }

        $pageTitle = $title ?? $component;

        if ($isKreft) {
            return response()->json([
                'component' => $component,
                'src' => $src,
                'props' => $resolved,
                'title' => $pageTitle,
                'url' => request()->getRequestUri(),
                'deferred' => $deferred,
                'merge' => $mergeKeys,
            ])->header('X-Kreft', 'true')->header('Vary', 'X-Kreft');
        }

        if (!empty($deferred)) {
            $resolved['__deferred'] = $deferred;
        }

        return view('kreft', [
            'src' => $src,
            'props' => $resolved,
            'title' => $pageTitle,
        ]);
    }
}
