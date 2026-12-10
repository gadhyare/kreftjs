/*
 * Generates `_kreft/edge.js`: Polished Native React Native implementation of all 44 Edge UI components.
 * Uses Ionicons from @expo/vector-icons and live theme tokens from __scaffold.theme.
 */
'use strict';

const { layoutAndNavSource } = require('./edge-native-layout.js');
const { controlsAndDisplaySource } = require('./edge-native-controls.js');

// Internal component-to-component dependencies preserved during tree-shaking.
const INTERNAL_DEPS = {
  EdgeHeader: ['EdgeTopBar'],
  EdgeTabBar: ['EdgeBottomNav'],
  EdgeTabs: ['EdgeBottomNav', 'EdgeSideNav', 'EdgeTopBar', 'EdgeAvatar', 'EdgeIcon'],
  EdgeSheet: ['EdgeBottomSheet'],
  EdgeInput: ['EdgeTextInput'],
  EdgeBottomNav: ['EdgeIcon'],
  EdgeSideNav: ['EdgeAvatar', 'EdgeIcon'],
  EdgeBottomSheet: ['EdgeIcon'],
  EdgeModal: ['EdgeIcon'],
  EdgeFullscreenModal: ['EdgeTopBar', 'EdgeIcon'],
  EdgeActionSheet: ['EdgeIcon'],
  EdgeMenu: ['EdgeModal', 'EdgeIcon'],
  EdgeButton: ['EdgeIcon'],
  EdgeFab: [],
  EdgeFabButton: ['EdgeIcon'],
  EdgeFabHost: ['EdgeFabButton', 'EdgeIcon'],
  EdgeTextInput: ['EdgeIcon'],
  EdgeCheckbox: ['EdgeIcon'],
  EdgeSelect: ['EdgeBottomSheet', 'EdgeIcon'],
  EdgeSlider: ['EdgeIcon'],
  EdgeAccordion: ['EdgeIcon'],
  EdgeMap: ['EdgeIcon'],
  EdgeWebView: ['EdgeIcon'],
  EdgeModalHost: ['EdgeAlertDialog', 'EdgeModal', 'EdgeTextInput', 'EdgeActionSheet', 'EdgeLoadingModal', 'EdgeToast', 'EdgeIcon'],
};

function expandUsedComponents(used) {
  const keep = new Set(used);
  let changed = true;
  while (changed) {
    changed = false;
    for (const name of Array.from(keep)) {
      for (const dep of INTERNAL_DEPS[name] || []) {
        if (!keep.has(dep)) { keep.add(dep); changed = true; }
      }
    }
  }
  return keep;
}

/**
 * Keeps only `export function/const <Name>` blocks referenced in `keep`, stripping unused Edge components.
 */
function treeShakeSource(combinedSource, keep) {
  const lines = combinedSource.split('\n');
  const out = [];
  let i = 0;
  let pruned = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Keep ION_MAP only if EdgeIcon is included.
    if (/^const ION_MAP\s*=/.test(line)) {
      const start = i;
      while (i < lines.length && lines[i].trim() !== '};') i++;
      if (keep.has('EdgeIcon')) out.push(...lines.slice(start, i + 1));
      i++;
      continue;
    }

    const aliasMatch = line.match(/^export const (Edge\w+|Kreft\w+)\s*=/);
    if (aliasMatch) {
      if (keep.has(aliasMatch[1])) out.push(line);
      else pruned++;
      i++;
      continue;
    }

    const fnMatch = line.match(/^export function (Edge\w+|Kreft\w+)\s*\(/);
    if (fnMatch) {
      const start = i;
      let depth = 0;
      let started = false;
      while (i < lines.length) {
        for (const ch of lines[i]) {
          if (ch === '{') { depth++; started = true; }
          else if (ch === '}') depth--;
        }
        i++;
        if (started && depth === 0) break;
      }
      if (keep.has(fnMatch[1])) out.push(...lines.slice(start, i));
      else pruned++;
      continue;
    }

    out.push(line);
    i++;
  }

  return { code: out.join('\n'), pruned };
}

function buildBaseTheme(cssVars = {}) {
  const v = cssVars || {};
  const theme = {
    bg: v['--edge-bg'] || v['--background'] || '#F8FAFC',
    card: v['--edge-card'] || '#FFFFFF',
    surface: v['--edge-surface'] || '#F1F5F9',
    border: v['--edge-border'] || 'rgba(15, 23, 42, 0.09)',
    fg: v['--edge-fg'] || v['--foreground'] || '#09090B',
    muted: v['--edge-muted'] || '#64748B',
    brand: v['--edge-brand'] || '#FB5F02',
    accent: v['--edge-accent'] || '#FB5F02',
    accentSoft: v['--edge-accent-soft'] || 'rgba(251, 95, 2, 0.12)',
    danger: v['--edge-danger'] || '#E11D48',
    success: v['--edge-success'] || '#10B981',
    warning: v['--edge-warning'] || '#F59E0B',
  };
  const optional = {
    topBg: v['--edge-top-bg'] || v['--edge-top'],
    topFg: v['--edge-top-fg'] || v['--edge-top-color'],
    sideBg: v['--edge-sidebar-bg'] || v['--edge-sidebar'] || v['--edge-side-bg'] || v['--edge-side'],
    sideFg: v['--edge-sidebar-fg'] || v['--edge-sidebar-color'] || v['--edge-side-fg'],
    sideActive: v['--edge-sidebar-active'] || v['--edge-side-active'],
    sideActiveBg: v['--edge-sidebar-active-bg'] || v['--edge-side-active-bg'],
    bottomBg: v['--edge-bottom-bg'] || v['--edge-bottom'],
    bottomFg: v['--edge-bottom-fg'] || v['--edge-bottom-color'],
    bottomActive: v['--edge-bottom-active'],
    bottomIndicator: v['--edge-bottom-indicator'],
    toastBg: v['--edge-toast-bg'] || v['--edge-toast'],
    toastFg: v['--edge-toast-fg'] || v['--edge-toast-color'],
  };
  for (const [key, val] of Object.entries(optional)) {
    if (val) theme[key] = val;
  }
  return theme;
}

function edgeNativeSource({ used = null, cssVars = {} } = {}) {
  const combined = `${layoutAndNavSource()}\n${controlsAndDisplaySource()}`;
  const shaken = used ? treeShakeSource(combined, expandUsedComponents(used)) : { code: combined, pruned: 0 };
  const baseTheme = buildBaseTheme(cssVars);

  return `/* Auto-generated by kreft build --target expo — Native Edge UI Kit${used ? ` (tree-shook ${shaken.pruned} unused)` : ' (all 44 components)'}. */
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, Easing, FlatList, I18nManager, Image, Linking, Modal, Pressable,
  RefreshControl, ScrollView, StyleSheet, Switch, Text as RNText, TextInput as RNTextInput, View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOCAL_ASSETS } from './assets.js';
import { fontFor } from './fonts.js';
import { ScreenShownContext, __bottomBars, __fabs, __modals, __resolveClass, __scaffold, __topBars } from './runtime.js';
import { themeStyles } from './theme-styles.js';

// Text and TextInput in the app's font (--edge-font in theme.css, the files in frontend/fonts/; see fonts.js).
// React Native has no font for a whole app, so the Edge components and every page's text draw with these.
// A text with its own fontFamily keeps it. The file is the weight (Cairo-Bold for 700), so fontWeight goes back
// to normal: iOS would otherwise look for a bold face of that file and fall back to the system font.
function withFont(style) {
  const flat = StyleSheet.flatten(style) || {};
  if (flat.fontFamily) return style;
  const family = fontFor(flat.fontWeight);
  return family ? [style, { fontFamily: family, fontWeight: 'normal' }] : style;
}

// Android measures Arabic, Persian and Hebrew text wrongly when it has letter spacing: it thinks the word is wider than
// it is and cuts it with "…" (a top bar titled "صلة" showed "ص…"). Letter spacing is made for Latin letters, and
// these scripts join their letters, so a text written in them gets none.
const RTL_LETTERS = /[\\u0590-\\u08FF\\uFB1D-\\uFDFF\\uFE70-\\uFEFF]/;
function hasRtlLetters(children) {
  if (typeof children === 'string') return RTL_LETTERS.test(children);
  if (Array.isArray(children)) return children.some(hasRtlLetters);
  return false;
}
function withoutRtlSpacing(style, children) {
  if (!hasRtlLetters(children)) return style;
  const flat = StyleSheet.flatten(style) || {};
  return flat.letterSpacing ? [style, { letterSpacing: 0 }] : style;
}
export const Text = React.forwardRef(function Text(props, ref) {
  return <RNText ref={ref} {...props} style={withoutRtlSpacing(withFont(props.style), props.children)} />;
});
export const TextInput = React.forwardRef(function TextInput(props, ref) {
  return <RNTextInput ref={ref} {...props} style={withFont(props.style)} />;
});
Text.displayName = 'Text';
TextInput.displayName = 'TextInput';

function pickThemeClass(name) {
  return name ? __resolveClass(null, name, themeStyles) : null;
}

const BASE_THEME = ${JSON.stringify(baseTheme, null, 2)};

function getTheme() {
  const custom = (__scaffold && __scaffold.theme) || {};
  return Object.assign({}, BASE_THEME, custom);
}
${shaken.code}
const s = StyleSheet.create({
  shell: { flex: 1 },
  dividerH: { height: 1, marginVertical: 12 },
  dividerV: { width: 1, marginHorizontal: 10, alignSelf: 'stretch' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  headerSide: { minWidth: 52, flexDirection: 'row', alignItems: 'center' },
  headerRight: { justifyContent: 'flex-end' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  headerSub: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  iconCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabBarWrap: { paddingHorizontal: 18, paddingBottom: 10, paddingTop: 4 },
  tabBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', borderTopWidth: 1, paddingVertical: 8, paddingHorizontal: 10 },
  tabBarFloating: { borderRadius: 28, borderWidth: 1, paddingVertical: 7, paddingHorizontal: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 18, elevation: 6 },
  tabBarCurvedWrap: { paddingHorizontal: 14, paddingBottom: 10, paddingTop: 22, overflow: 'visible' },
  tabBarCurved: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', borderRadius: 24, paddingVertical: 10, paddingHorizontal: 8, overflow: 'visible', shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 18, elevation: 8 },
  tabBarCapsuleWrap: { alignItems: 'center', justifyContent: 'center', paddingBottom: 12, paddingTop: 6 },
  tabBarCapsule: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.22, shadowRadius: 20, elevation: 10 },
  tabCapsuleBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  tabItemCurved: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', overflow: 'visible', minHeight: 46 },
  tabCurvedNotch: { width: 62, height: 62, borderRadius: 31, marginTop: -38, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 6 },
  tabCurvedBubble: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  tabCurvedIconSlot: { height: 26, alignItems: 'center', justifyContent: 'center' },
  tabBadge: { position: 'absolute', top: -5, right: -10, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EF4444' },
  tabBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 12, gap: 2 },
  tabLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.1 },
  drawerBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.42)', flexDirection: 'row' },
  drawerBody: { width: 280, padding: 20, paddingTop: 52, shadowColor: '#000', shadowOffset: { width: 4, height: 0 }, shadowOpacity: 0.18, shadowRadius: 20, elevation: 10 },
  drawerHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  drawerTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, marginBottom: 4 },
  drawerLabel: { fontSize: 15, fontWeight: '600' },
  tabRow: { flexDirection: 'row', gap: 8, paddingVertical: 6 },
  tabRowItem: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
  tabRowText: { fontSize: 13, fontWeight: '600' },
  card: { borderRadius: 18, padding: 16, borderWidth: 1, marginBottom: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 2 },
  cardTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2, marginBottom: 4 },
  cardSub: { fontSize: 13, marginBottom: 8 },
  btn: { borderRadius: 14, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 2 },
  btnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnDisabled: { opacity: 0.5 },
  btnText: { fontSize: 15, fontWeight: '600', letterSpacing: 0.1 },
  fab: { position: 'absolute', right: 20, bottom: 24, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.22, shadowRadius: 12, elevation: 6 },
  fabText: { color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
  pressedScale: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  field: { marginBottom: 12, flexGrow: 1, minWidth: 140 },
  fieldLabel: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 48, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 1 },
  inputInner: { flex: 1, fontSize: 15, paddingVertical: 10 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  toggleLabel: { fontSize: 15, fontWeight: '500' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  checkBox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioOuter: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioInner: { width: 10, height: 10, borderRadius: 5 },
  selectBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 48 },
  selectText: { fontSize: 15 },
  sliderRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sliderBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { flex: 1, height: 8, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  bodyText: { fontSize: 15, lineHeight: 22 },
  list: { padding: 16 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, alignSelf: 'flex-start' },
  chipText: { fontSize: 13, fontWeight: '600' },
  accordionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  embedCard: { borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  sheetBody: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 34 },
  sheetHandle: { width: 42, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  sheetTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2, marginBottom: 14 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'center', padding: 24 },
  modalBody: { borderRadius: 22, padding: 22 },
  modalHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  dialogBtn: { paddingVertical: 11, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center', justifyContent: 'center', minWidth: 84 },
  menuItem: { paddingVertical: 14, borderBottomWidth: 1 },
  menuItemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1 },
  cancelSheetBtn: { marginTop: 14, paddingVertical: 13, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  loadingBox: { alignSelf: 'center', borderRadius: 18, paddingVertical: 24, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center', minWidth: 160 },
  menuText: { fontSize: 15, fontWeight: '500' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 15, fontWeight: '700' },
  toastWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 9999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  toast: { maxWidth: '100%', borderRadius: 16, paddingVertical: 13, paddingHorizontal: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 12 },
  toastText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
`;
}

module.exports = { edgeNativeSource };
