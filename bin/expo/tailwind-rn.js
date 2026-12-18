/*
 * Zero-dependency Tailwind utility class -> React Native style resolver.
 *
 * Used both at compile time (for static `class="flex-row p-4 bg-white rounded-2xl"`)
 * and emitted into `_kreft/runtime.js` for dynamic `class={...}` expressions.
 *
 * Expo apps style plain tags with NativeWind by default (see nativewind.js). This resolver still styles
 * the classes on Edge components and the app's own components, and every class in an app built with
 * --no-nativewind or EXPO_NATIVEWIND=false.
 */
'use strict';

const COLORS = {
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
  'slate-50': '#F8FAFC', 'slate-100': '#F1F5F9', 'slate-200': '#E2E8F0', 'slate-300': '#CBD5E1',
  'slate-400': '#94A3B8', 'slate-500': '#64748B', 'slate-600': '#475569', 'slate-700': '#334155',
  'slate-800': '#1E293B', 'slate-900': '#0F172A', 'slate-950': '#020617',
  'gray-50': '#F9FAFB', 'gray-100': '#F3F4F6', 'gray-200': '#E5E7EB', 'gray-300': '#D1D5DB',
  'gray-400': '#9CA3AF', 'gray-500': '#6B7280', 'gray-600': '#4B5563', 'gray-700': '#374151',
  'gray-800': '#1F2937', 'gray-900': '#111827',
  'zinc-100': '#F4F4F5', 'zinc-200': '#E4E4E7', 'zinc-500': '#71717A', 'zinc-800': '#27272A', 'zinc-900': '#18181B',
  'stone-50': '#FAFAF9', 'stone-100': '#F5F5F4', 'stone-200': '#E7E5E4', 'stone-500': '#78716C', 'stone-800': '#292524', 'stone-900': '#1C1917',
  'red-50': '#FEF2F2', 'red-100': '#FEE2E2', 'red-500': '#EF4444', 'red-600': '#DC2626', 'red-700': '#B91C1C',
  'orange-50': '#FFF7ED', 'orange-100': '#FFEDD5', 'orange-500': '#F97316', 'orange-600': '#EA580C', 'orange-700': '#C2410C',
  'amber-50': '#FFFBEB', 'amber-100': '#FEF3C7', 'amber-500': '#F59E0B', 'amber-600': '#D97706',
  'yellow-100': '#FEF9C3', 'yellow-400': '#FACC15', 'yellow-500': '#EAB308',
  'green-50': '#F0FDF4', 'green-100': '#DCFCE7', 'green-500': '#22C55E', 'green-600': '#16A34A', 'green-700': '#15803D',
  'emerald-50': '#ECFDF5', 'emerald-500': '#10B981', 'emerald-600': '#059669',
  'teal-500': '#14B8A6', 'teal-600': '#0D9488',
  'cyan-500': '#06B6D4', 'sky-500': '#0EA5E9',
  'blue-50': '#EFF6FF', 'blue-100': '#DBEAFE', 'blue-500': '#3B82F6', 'blue-600': '#2563EB', 'blue-700': '#1D4ED8',
  'indigo-50': '#EEF2FF', 'indigo-500': '#6366F1', 'indigo-600': '#4F46E5',
  'violet-500': '#8B5CF6', 'purple-500': '#A855F7', 'purple-600': '#9333EA',
  'pink-500': '#EC4899', 'rose-500': '#F43F5E', 'rose-600': '#E11D48',
};

const FIXED_CLASSES = {
  flex: { display: 'flex' },
  'flex-1': { flex: 1 },
  'flex-row': { flexDirection: 'row' },
  'flex-col': { flexDirection: 'column' },
  'flex-wrap': { flexWrap: 'wrap' },
  'items-start': { alignItems: 'flex-start' },
  'items-center': { alignItems: 'center' },
  'items-end': { alignItems: 'flex-end' },
  'items-stretch': { alignItems: 'stretch' },
  'justify-start': { justifyContent: 'flex-start' },
  'justify-center': { justifyContent: 'center' },
  'justify-end': { justifyContent: 'flex-end' },
  'justify-between': { justifyContent: 'space-between' },
  'justify-around': { justifyContent: 'space-around' },
  'justify-evenly': { justifyContent: 'space-evenly' },
  'self-start': { alignSelf: 'flex-start' },
  'self-center': { alignSelf: 'center' },
  'self-end': { alignSelf: 'flex-end' },
  'self-stretch': { alignSelf: 'stretch' },
  relative: { position: 'relative' },
  absolute: { position: 'absolute' },
  'inset-0': { top: 0, right: 0, bottom: 0, left: 0 },
  'overflow-hidden': { overflow: 'hidden' },
  hidden: { display: 'none' },
  'w-full': { width: '100%' },
  'h-full': { height: '100%' },
  'w-1/2': { width: '50%' },
  'w-1/3': { width: '33.333%' },
  'w-2/3': { width: '66.667%' },
  'text-xs': { fontSize: 12, lineHeight: 16 },
  'text-sm': { fontSize: 14, lineHeight: 20 },
  'text-base': { fontSize: 16, lineHeight: 24 },
  'text-lg': { fontSize: 18, lineHeight: 26 },
  'text-xl': { fontSize: 20, lineHeight: 28 },
  'text-2xl': { fontSize: 24, lineHeight: 32 },
  'text-3xl': { fontSize: 30, lineHeight: 36 },
  'text-4xl': { fontSize: 36, lineHeight: 42 },
  'font-normal': { fontWeight: '400' },
  'font-medium': { fontWeight: '500' },
  'font-semibold': { fontWeight: '600' },
  'font-bold': { fontWeight: '700' },
  'font-extrabold': { fontWeight: '800' },
  'text-left': { textAlign: 'left' },
  'text-center': { textAlign: 'center' },
  'text-right': { textAlign: 'right' },
  uppercase: { textTransform: 'uppercase' },
  lowercase: { textTransform: 'lowercase' },
  capitalize: { textTransform: 'capitalize' },
  underline: { textDecorationLine: 'underline' },
  'line-through': { textDecorationLine: 'line-through' },
  border: { borderWidth: 1 },
  'border-0': { borderWidth: 0 },
  'border-2': { borderWidth: 2 },
  'border-4': { borderWidth: 4 },
  'border-t': { borderTopWidth: 1 },
  'border-b': { borderBottomWidth: 1 },
  'border-l': { borderLeftWidth: 1 },
  'border-r': { borderRightWidth: 1 },
  rounded: { borderRadius: 6 },
  'rounded-none': { borderRadius: 0 },
  'rounded-sm': { borderRadius: 4 },
  'rounded-md': { borderRadius: 8 },
  'rounded-lg': { borderRadius: 10 },
  'rounded-xl': { borderRadius: 12 },
  'rounded-2xl': { borderRadius: 16 },
  'rounded-3xl': { borderRadius: 24 },
  'rounded-full': { borderRadius: 9999 },
  // shadow-none must also clear elevation: on Android the shadow is elevation, so a component's own
  // elevation (EdgeCard has elevation 2) would stay without it.
  'shadow-none': { shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
  shadow: { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 6, elevation: 3 },
  'shadow-sm': { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 3, elevation: 1 },
  'shadow-md': { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, elevation: 4 },
  'shadow-lg': { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, elevation: 6 },
};

// p-, px-, py-, m-, mx- and my- are written side by side (my-1 → marginTop and marginBottom), as CSS does. In React
// Native a side beats a shorthand whatever comes later, so <edge-card>'s own marginBottom would win over my-1.
const SPACING_PREFIXES = {
  p: ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'], px: ['paddingLeft', 'paddingRight'], py: ['paddingTop', 'paddingBottom'],
  pt: 'paddingTop', pr: 'paddingRight', pb: 'paddingBottom', pl: 'paddingLeft',
  m: ['marginTop', 'marginRight', 'marginBottom', 'marginLeft'], mx: ['marginLeft', 'marginRight'], my: ['marginTop', 'marginBottom'],
  mt: 'marginTop', mr: 'marginRight', mb: 'marginBottom', ml: 'marginLeft',
  gap: 'gap', 'gap-x': 'columnGap', 'gap-y': 'rowGap',
  w: 'width', h: 'height', 'min-h': 'minHeight', 'max-w': 'maxWidth',
  top: 'top', right: 'right', bottom: 'bottom', left: 'left',
};

// { marginTop: 4, marginBottom: 4 } for my-1: one value on the property, or on each side of it
const spacingStyle = (prop, value) => (Array.isArray(prop) ? Object.fromEntries(prop.map((p) => [p, value])) : { [prop]: value });

// Tailwind's order, whatever the order in class="": m-/p- first, then mx-/my-/px-/py-, then the rest (mt-4 beats
// m-2 wherever it is written). Now that m-2 writes every side, the order the classes are applied in matters.
const twTier = (token) => (/^[mp]-/.test(token) ? 0 : /^[mp][xy]-/.test(token) ? 1 : 2);
function tailwindOrder(tokens) {
  return tokens.map((t, i) => [t, i]).sort((a, b) => twTier(a[0]) - twTier(b[0]) || a[1] - b[1]).map((x) => x[0]);
}

function parseArbitraryLength(raw) {
  if (/^-?\d+(?:\.\d+)?%$/.test(raw)) return raw;
  const px = raw.match(/^(-?\d+(?:\.\d+)?)(?:px)?$/);
  return px ? Number(px[1]) : null;
}

function parseColorToken(token) {
  if (COLORS[token]) return COLORS[token];
  const arb = token.match(/^\[(.+)\]$/);
  if (arb && /^(?:#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))$/.test(arb[1])) return arb[1];
  return null;
}

/**
 * Resolves a single Tailwind utility token (e.g. `p-4`, `bg-[#FFF6EB]`, `rounded-2xl`)
 * to a React Native style object, or `null` if not a Tailwind utility.
 */
function resolveTailwindToken(token) {
  if (!token) return null;
  if (FIXED_CLASSES[token]) return FIXED_CLASSES[token];

  const colorMatch = token.match(/^(bg|text|border)-(.+)$/);
  if (colorMatch) {
    const color = parseColorToken(colorMatch[2]);
    if (color) {
      const prop = colorMatch[1] === 'bg' ? 'backgroundColor' : colorMatch[1] === 'text' ? 'color' : 'borderColor';
      return { [prop]: color };
    }
  }

  const radiusArb = token.match(/^rounded-\[([^\]]+)\]$/);
  if (radiusArb) {
    const num = parseArbitraryLength(radiusArb[1]);
    if (typeof num === 'number') return { borderRadius: num };
  }

  const textArb = token.match(/^text-\[([^\]]+)\]$/);
  if (textArb) {
    const num = parseArbitraryLength(textArb[1]);
    if (typeof num === 'number') return { fontSize: num };
  }

  const opMatch = token.match(/^opacity-(\d+)$/);
  if (opMatch) return { opacity: Math.max(0, Math.min(1, Number(opMatch[1]) / 100)) };

  const zMatch = token.match(/^z-(\d+)$/);
  if (zMatch) return { zIndex: Number(zMatch[1]) };

  const spaceMatch = token.match(/^(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|w|h|min-h|max-w|top|right|bottom|left)-(.+)$/);
  if (spaceMatch) {
    const prop = SPACING_PREFIXES[spaceMatch[1]];
    const raw = spaceMatch[2];
    const arb = raw.match(/^\[([^\]]+)\]$/);
    if (arb) {
      const val = parseArbitraryLength(arb[1]);
      if (val != null) return spacingStyle(prop, val);
    } else if (/^\d+(?:\.5)?$/.test(raw)) {
      return spacingStyle(prop, Number(raw) * 4);
    }
  }

  return null;
}

/**
 * Generates the runtime helper string embedded in `_kreft/runtime.js` for dynamic Tailwind classes.
 */
function tailwindRuntimeSource() {
  return `
const TW_COLORS = ${JSON.stringify(COLORS)};
const TW_FIXED = ${JSON.stringify(FIXED_CLASSES)};
const TW_SPACE = ${JSON.stringify(SPACING_PREFIXES)};
const twCache = new Map();
// my-1 → marginTop and marginBottom, as at build time (tailwind-rn.js): a side beats a shorthand in React Native
const twSpread = (prop, v) => (Array.isArray(prop) ? Object.fromEntries(prop.map((p) => [p, v])) : { [prop]: v });
// Tailwind's order: m-/p- first, then mx-/my-/px-/py-, then the rest (tailwindOrder in tailwind-rn.js)
const twTier = (t) => (/^[mp]-/.test(t) ? 0 : /^[mp][xy]-/.test(t) ? 1 : 2);
function twOrder(names) {
  return names.map((t, i) => [t, i]).sort((a, b) => twTier(a[0]) - twTier(b[0]) || a[1] - b[1]).map((x) => x[0]);
}

export function __tw(token) {
  if (!token) return null;
  if (twCache.has(token)) return twCache.get(token);
  let res = TW_FIXED[token] || null;
  if (!res) {
    const cm = token.match(/^(bg|text|border)-(.+)$/);
    if (cm) {
      const raw = cm[2];
      const arb = raw.match(/^\\[(.+)\\]$/);
      const col = TW_COLORS[raw] || (arb && /^(?:#[0-9a-fA-F]{3,8}|rgba?\\([^)]+\\))$/.test(arb[1]) ? arb[1] : null);
      if (col) res = { [cm[1] === 'bg' ? 'backgroundColor' : cm[1] === 'text' ? 'color' : 'borderColor']: col };
    }
  }
  if (!res) {
    const sm = token.match(/^(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|w|h|min-h|max-w|top|right|bottom|left)-(.+)$/);
    if (sm) {
      const prop = TW_SPACE[sm[1]];
      const raw = sm[2];
      const arb = raw.match(/^\\[([^\\]]+)\\]$/);
      if (arb) {
        if (/^-?\\d+(?:\\.\\d+)?%$/.test(arb[1])) res = twSpread(prop, arb[1]);
        else { const n = arb[1].match(/^(-?\\d+(?:\\.\\d+)?)(?:px)?$/); if (n) res = twSpread(prop, Number(n[1])); }
      } else if (/^\\d+(?:\\.5)?$/.test(raw)) {
        res = twSpread(prop, Number(raw) * 4);
      }
    }
  }
  if (!res) {
    const op = token.match(/^opacity-(\\d+)$/);
    if (op) res = { opacity: Math.max(0, Math.min(1, Number(op[1]) / 100)) };
  }
  twCache.set(token, res);
  return res;
}
`;
}

module.exports = {
  resolveTailwindToken,
  tailwindOrder,
  tailwindRuntimeSource,
};
