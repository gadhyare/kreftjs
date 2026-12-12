/*
 * Controls, Inputs, Display, Media, and Feedback Native Edge components (25 of 44 + helpers).
 * Uses Ionicons + live theme tokens from __scaffold.theme.
 */
'use strict';

function controlsAndDisplaySource() {
  return `
/* ---------- Inputs & Controls ---------- */
// Keys that style text. A control whose label is its own Text (a button, a chip) takes these for the label.
const TEXT_STYLE_KEYS = /^(color|font|textAlign|letterSpacing|lineHeight|textDecoration|textTransform)/;
function splitTextStyle(style) {
  const flat = StyleSheet.flatten(style) || {};
  const parts = { outer: {}, text: {} };
  for (const key of Object.keys(flat)) {
    if (TEXT_STYLE_KEYS.test(key)) parts.text[key] = flat[key];
    else parts.outer[key] = flat[key];
  }
  return parts;
}

export function EdgeButton({ label = '', variant = 'primary', size = 'md', icon, disabled = false, loading = false, onPress, style, children }) {
  const t = getTheme();
  const parts = splitTextStyle(style);
  const isOutline = variant === 'outline' || variant === 'ghost';
  const isSecondary = variant === 'secondary';
  const isDanger = variant === 'danger';
  const bg = isOutline ? 'transparent' : isSecondary ? t.surface : isDanger ? t.danger : t.accent;
  const fg = isOutline ? t.fg : isSecondary ? t.fg : '#FFFFFF';
  const pad = size === 'sm' ? { paddingVertical: 8, paddingHorizontal: 14, minHeight: 36 }
    : size === 'lg' ? { paddingVertical: 15, paddingHorizontal: 22, minHeight: 52 }
    : { paddingVertical: 12, paddingHorizontal: 18, minHeight: 46 };

  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        pad,
        { backgroundColor: bg },
        isOutline && { borderWidth: 1.2, borderColor: t.border, shadowOpacity: 0, elevation: 0 },
        (disabled || loading) && s.btnDisabled,
        pressed && !disabled && s.pressedScale,
        parts.outer,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={s.btnInner}>
          {icon ? <EdgeIcon name={icon} size={17} color={fg} /> : null}
          <Text style={[s.btnText, { color: fg }, parts.text]}>{children || label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function EdgeButtonGroup({ gap = 10, style, children }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

// Where <edge-fab> floats, as on the web: position end (the right in English, the left in Arabic), start, center,
// right or left, and bottom in points (24 by default; about 100 above a bottom bar). React Native swaps left and
// right in a right-to-left app, so right and left are written the other way round there, to stay where they say.
function fabPlace(position, bottom) {
  const swapped = I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL !== false;
  const at = Number(bottom);
  const place = { right: undefined, left: undefined, bottom: Number.isFinite(at) ? at : 24 };
  if (position === 'center') return { ...place, alignSelf: 'center' };
  if (position === 'start') return { ...place, start: 20 };
  if (position === 'right') return { ...place, [swapped ? 'left' : 'right']: 20 };
  if (position === 'left') return { ...place, [swapped ? 'right' : 'left']: 20 };
  return { ...place, end: 20 };
}

// <edge-fab> floats over the whole screen from any page, as on the web. It draws nothing where it is written:
// while its page is shown it puts its props in __fabs (runtime.js), and EdgeFabHost, at the top of the app, draws
// the button. A kept tab that is hidden takes its button away, and it comes back with the tab.
export function EdgeFab({ icon = 'plus', label = '', position = 'end', bottom, onPress, style, children }) {
  const shown = React.useContext(ScreenShownContext);
  const key = useRef(null);
  if (!key.current) key.current = {};
  useEffect(() => {
    if (shown) __fabs.set(key.current, { icon, label, position, bottom, onPress, style, children });
    else __fabs.remove(key.current);
  });
  useEffect(() => () => __fabs.remove(key.current), []);
  return null;
}

// Draws the <edge-fab> buttons over the screen: 24 points above the bottom bar (its height comes from
// __bottomBars), or above the home indicator without one; bottom={…} puts a button where it says.
export function EdgeFabHost() {
  const [fabs, setFabs] = useState(__fabs.list());
  const [barHeight, setBarHeight] = useState(__bottomBars.height());
  const insets = useSafeAreaInsets();
  useEffect(() => {
    setFabs(__fabs.list());
    return __fabs.subscribe(setFabs);
  }, []);
  useEffect(() => {
    setBarHeight(__bottomBars.height());
    return __bottomBars.subscribe(() => setBarHeight(__bottomBars.height()));
  }, []);
  if (!fabs.length) return null;
  const above = 24 + (barHeight || insets.bottom);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      {fabs.map((f, i) => <EdgeFabButton key={i} {...f} bottom={f.bottom == null || f.bottom === '' ? above : f.bottom} />)}
    </View>
  );
}

// The round button itself, placed by position and bottom (fabPlace)
export function EdgeFabButton({ icon = 'plus', label = '', position = 'end', bottom = 24, onPress, style, children }) {
  const t = getTheme();
  const parts = splitTextStyle(style);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.fab, fabPlace(position, bottom), { backgroundColor: t.accent }, pressed && s.pressedScale, parts.outer]}>
      {children || (label ? <Text style={[s.fabText, parts.text]}>{label}</Text> : <EdgeIcon name={icon} size={24} color="#FFFFFF" />)}
    </Pressable>
  );
}

export function EdgePressable({ onPress, onLongPress, disabled = false, style, children }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [pressed && !disabled && s.pressedScale, style]}>
      {children}
    </Pressable>
  );
}

export function EdgeGestureArea({ onPress, onTap, onLongPress, style, children }) {
  return (
    <Pressable onPress={onPress || onTap} onLongPress={onLongPress} style={style}>
      {children}
    </Pressable>
  );
}

// A class or style on a text input styles the box the user types in (its colour, border, corners, padding and
// shadow) and the text (colour, font). Margins and size stay on the outer view that holds the label.
const FIELD_BOX_STYLE = /^(background|border|shadow|elevation|padding|opacity)/;
const FIELD_TEXT_STYLE = /^(color|font|textAlign|letterSpacing|lineHeight)/;
function splitFieldStyle(style) {
  const flat = StyleSheet.flatten(style) || {};
  const parts = { outer: {}, box: {}, text: {} };
  for (const key of Object.keys(flat)) {
    if (FIELD_BOX_STYLE.test(key)) parts.box[key] = flat[key];
    else if (FIELD_TEXT_STYLE.test(key)) parts.text[key] = flat[key];
    else parts.outer[key] = flat[key];
  }
  return parts;
}

// icon sits before the text by default; iconPosition="right" puts it after. A password field shows an eye
// button that shows or hides the text; passwordToggle={false} removes it.
// border={false} (or "none") drops the outline and shadow={false} the shadow; variant="filled" is a grey field
// with neither, as on the web (templates/mobile/edge/EdgeTextInput.kreft).
const isOff = (v) => v === false || v === 0 || v === 'none' || v === 'false' || v === '0';
export function EdgeTextInput({ label = '', value = '', placeholder = '', icon, iconPosition = 'left', onChangeText, secureTextEntry = false, type = '', passwordToggle = true, multiline = false, variant = 'outline', border = true, shadow = true, style }) {
  const t = getTheme();
  const filled = variant === 'filled';
  const boxLook = [
    { backgroundColor: filled ? t.surface : t.card, borderColor: t.border },
    (filled || isOff(border)) && { borderWidth: 0 },
    (filled || isOff(shadow)) && { shadowOpacity: 0, elevation: 0 },
  ];
  const parts = splitFieldStyle(style);
  const [hidden, setHidden] = useState(true);
  const isPassword = Boolean(secureTextEntry || type === 'password');
  const showToggle = isPassword && passwordToggle !== false;
  const secure = isPassword && (!showToggle || hidden);
  const iconEl = icon ? <EdgeIcon name={icon} size={18} color={t.muted} /> : null;
  const toggleEl = showToggle ? (
    <Pressable onPress={() => setHidden(!hidden)} hitSlop={8} accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'}>
      <EdgeIcon name={hidden ? 'eye' : 'eye-off'} size={18} color={t.muted} />
    </Pressable>
  ) : null;
  return (
    <View style={[s.field, parts.outer]}>
      {label ? <Text style={[s.fieldLabel, { color: t.fg }]}>{label}</Text> : null}
      <View style={[s.inputWrap, ...boxLook, parts.box]}>
        {iconPosition === 'right' ? null : iconEl}
        <TextInput
          value={String(value ?? '')}
          placeholder={placeholder}
          placeholderTextColor={t.muted}
          onChangeText={onChangeText}
          secureTextEntry={secure}
          multiline={Boolean(multiline)}
          style={[s.inputInner, { color: t.fg }, multiline && { minHeight: 84, textAlignVertical: 'top' }, parts.text]}
        />
        {iconPosition === 'right' ? iconEl : null}
        {toggleEl}
      </View>
    </View>
  );
}
export const EdgeInput = EdgeTextInput;

export function EdgeToggle({ label = '', value = false, checked = false, onChange, onValueChange, style }) {
  const t = getTheme();
  const on = Boolean(value || checked);
  const handle = onValueChange || onChange;
  return (
    <View style={[s.toggleRow, style]}>
      {label ? <Text style={[s.toggleLabel, { color: t.fg }]}>{label}</Text> : null}
      <Switch value={on} onValueChange={(next) => handle && handle(next)} trackColor={{ false: t.border, true: t.accent }} thumbColor="#FFFFFF" />
    </View>
  );
}

export function EdgeCheckbox({ label = '', value = false, checked = false, onChange, onValueChange, onPress, style }) {
  const t = getTheme();
  const on = Boolean(value || checked);
  const toggleCheck = () => {
    if (onValueChange) onValueChange(!on);
    else if (onChange) onChange(!on);
    if (onPress) onPress(!on);
  };
  return (
    <Pressable onPress={toggleCheck} style={[s.checkRow, style]}>
      <View style={[s.checkBox, { borderColor: t.border, backgroundColor: t.card }, on && { backgroundColor: t.accent, borderColor: t.accent }]}>
        {on ? <EdgeIcon name="check" size={14} color="#FFFFFF" /> : null}
      </View>
      {label ? <Text style={[s.toggleLabel, { color: t.fg }]}>{label}</Text> : null}
    </Pressable>
  );
}

export function EdgeRadioGroup({ options = [], value = '', onChange, style }) {
  const t = getTheme();
  const list = Array.isArray(options) ? options : [];
  return (
    <View style={[{ gap: 10 }, style]}>
      {list.map((opt, idx) => {
        const val = typeof opt === 'string' ? opt : (opt.value ?? opt.id ?? String(idx));
        const label = typeof opt === 'string' ? opt : (opt.label || String(val));
        const selected = val === value;
        return (
          <Pressable key={String(val)} onPress={() => onChange && onChange(val)} style={s.checkRow}>
            <View style={[s.radioOuter, { borderColor: selected ? t.accent : t.border }]}>
              {selected ? <View style={[s.radioInner, { backgroundColor: t.accent }]} /> : null}
            </View>
            <Text style={[s.toggleLabel, { color: t.fg }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function EdgeSelect({ label = '', options = [], value = '', placeholder = 'Select...', onChange, style }) {
  const t = getTheme();
  const [open, setOpen] = useState(false);
  const list = Array.isArray(options) ? options : [];
  const current = list.find((o) => (typeof o === 'string' ? o : o.value) === value);
  const currentLabel = current ? (typeof current === 'string' ? current : current.label) : '';
  return (
    <View style={[s.field, style]}>
      {label ? <Text style={[s.fieldLabel, { color: t.fg }]}>{label}</Text> : null}
      <Pressable onPress={() => setOpen(true)} style={[s.selectBtn, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[s.selectText, { color: currentLabel ? t.fg : t.muted }]}>{currentLabel || placeholder}</Text>
        <EdgeIcon name="chevron-down" size={16} color={t.muted} />
      </Pressable>
      <EdgeBottomSheet open={open} title={label || 'Select'} onClose={() => setOpen(false)}>
        {list.map((opt, idx) => {
          const val = typeof opt === 'string' ? opt : (opt.value ?? String(idx));
          const text = typeof opt === 'string' ? opt : (opt.label || String(val));
          return (
            <Pressable key={String(val)} onPress={() => { onChange && onChange(val); setOpen(false); }} style={[s.menuItem, { borderBottomColor: t.border }]}>
              <Text style={[s.menuText, { color: val === value ? t.accent : t.fg, fontWeight: val === value ? '700' : '500' }]}>{text}</Text>
            </Pressable>
          );
        })}
      </EdgeBottomSheet>
    </View>
  );
}

export function EdgeSlider({ value = 0, min = 0, max = 100, step = 1, onChange, style }) {
  const t = getTheme();
  const pct = Math.max(0, Math.min(100, ((Number(value) - min) / Math.max(1, max - min)) * 100));
  const bump = (dir) => {
    const next = Math.max(min, Math.min(max, Number(value) + dir * step));
    if (onChange) onChange(next);
  };
  return (
    <View style={[s.sliderRow, style]}>
      <Pressable onPress={() => bump(-1)} style={[s.sliderBtn, { backgroundColor: t.card, borderColor: t.border }]}>
        <EdgeIcon name="minus" size={16} color={t.fg} />
      </Pressable>
      <View style={[s.progressTrack, { backgroundColor: t.surface }]}>
        <View style={[s.progressFill, { width: \`\${pct}%\`, backgroundColor: t.accent }]} />
      </View>
      <Pressable onPress={() => bump(1)} style={[s.sliderBtn, { backgroundColor: t.card, borderColor: t.border }]}>
        <EdgeIcon name="plus" size={16} color={t.fg} />
      </Pressable>
    </View>
  );
}

/* ---------- Display, Media & Feedback ---------- */
export function EdgeText({ size, weight, color, align, style, children }) {
  const t = getTheme();
  return (
    <Text style={[s.bodyText, { color: color || t.fg }, size && { fontSize: Number(size) }, weight && { fontWeight: String(weight) }, align && { textAlign: align }, style]}>
      {children}
    </Text>
  );
}

export function EdgeBadge({ label = '', tone = 'default', style, children }) {
  const t = getTheme();
  const bg = tone === 'success' ? '#DCFCE7' : tone === 'danger' ? '#FEE2E2' : t.accentSoft;
  const fg = tone === 'success' ? '#15803D' : tone === 'danger' ? '#B91C1C' : t.accent;
  return (
    <View style={[s.badge, { backgroundColor: bg }, style]}>
      <Text style={[s.badgeText, { color: fg }]}>{children || label}</Text>
    </View>
  );
}

export function EdgeChip({ label = '', selected = false, active = false, onPress, style, children }) {
  const t = getTheme();
  const parts = splitTextStyle(style);
  const isOn = Boolean(selected || active);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        s.chip,
        { backgroundColor: t.card, borderColor: t.border },
        isOn && { backgroundColor: t.accent, borderColor: t.accent },
        pressed && s.pressedScale,
        parts.outer,
      ]}
    >
      <Text style={[s.chipText, { color: isOn ? '#FFFFFF' : t.fg }, parts.text]}>{children || label}</Text>
    </Pressable>
  );
}

const ION_MAP = {
  home: ['home-outline', 'home'],
  cart: ['bag-handle-outline', 'bag-handle'],
  back: ['arrow-back', 'arrow-back'],
  search: ['search-outline', 'search'],
  eye: ['eye-outline', 'eye'],
  'eye-off': ['eye-off-outline', 'eye-off'],
  heart: ['heart-outline', 'heart'],
  star: ['star-outline', 'star'],
  plus: ['add', 'add'],
  minus: ['remove', 'remove'],
  check: ['checkmark', 'checkmark'],
  close: ['close', 'close'],
  menu: ['menu-outline', 'menu'],
  settings: ['settings-outline', 'settings'],
  user: ['person-outline', 'person'],
  bell: ['notifications-outline', 'notifications'],
  share: ['share-outline', 'share'],
  trash: ['trash-outline', 'trash'],
  edit: ['create-outline', 'create'],
  info: ['information-circle-outline', 'information-circle'],
  'chevron-down': ['chevron-down', 'chevron-down'],
  'chevron-up': ['chevron-up', 'chevron-up'],
  'chevron-left': ['chevron-back', 'chevron-back'],
  'chevron-right': ['chevron-forward', 'chevron-forward'],
  map: ['location-outline', 'location'],
  'map-pin': ['location-outline', 'location'],
  tool: ['construct-outline', 'construct'],
  wrench: ['build-outline', 'build'],
  zap: ['flash-outline', 'flash'],
  sun: ['sunny-outline', 'sunny'],
  moon: ['moon-outline', 'moon'],
  bookmark: ['bookmark-outline', 'bookmark'],
  calendar: ['calendar-outline', 'calendar'],
  sparkles: ['sparkles-outline', 'sparkles'],
  chat: ['chatbubble-ellipses-outline', 'chatbubble-ellipses'],
  phone: ['call-outline', 'call'],
  mail: ['mail-outline', 'mail'],
  globe: ['globe-outline', 'globe'],
  folder: ['folder-outline', 'folder'],
  document: ['document-text-outline', 'document-text'],
  file: ['document-outline', 'document'],
  play: ['play-circle-outline', 'play-circle'],
  image: ['image-outline', 'image'],
  people: ['people-outline', 'people'],
  grid: ['grid-outline', 'grid'],
  list: ['list-outline', 'list'],
  upload: ['cloud-upload-outline', 'cloud-upload'],
  ellipsis: ['ellipsis-horizontal', 'ellipsis-horizontal'],
  'arrow-down': ['arrow-down', 'arrow-down'],
};

// The Ionicons name to draw. Kreft's own names (home, user) are line icons, solid when filled (a selected tab).
// Any other name is an Ionicons name, where "book" is solid and "book-outline" the line one: it follows the same
// rule when Ionicons has an outline for it, so book sits beside home in a bar in the same style. A name that
// already picks a style (car-sharp, book-outline) is drawn as written.
function ionNameFor(key, filled) {
  const pair = ION_MAP[key];
  if (pair) return pair[filled ? 1 : 0];
  if (filled || /-(outline|sharp)$/.test(key)) return key;
  const glyphs = Ionicons && Ionicons.glyphMap;
  return glyphs && glyphs[key + '-outline'] !== undefined ? key + '-outline' : key;
}

export function EdgeIcon({ name = '', filled = false, size = 18, color, style }) {
  const t = getTheme();
  const col = color || t.fg;
  const ionName = ionNameFor(String(name).toLowerCase(), filled);
  if (Ionicons) {
    return <Ionicons name={ionName} size={Number(size)} color={col} style={style} />;
  }
  return <Text style={[{ fontSize: Number(size), color: col }, style]}>•</Text>;
}

// <img src="logo.png"> or <img :src={url}>: an image from frontend/ comes from the app bundle, a web address loads.
export function kreftAsset(src) {
  const raw = String(src == null ? '' : src);
  const key = raw.replace(/^[.]?[/]+/, '');
  return LOCAL_ASSETS[key] || LOCAL_ASSETS['/' + key] || { uri: raw };
}

export function EdgeImage({ src = '', height = 140, radius = 14, fit = 'cover', style }) {
  const t = getTheme();
  const box = { width: '100%', height: Number(height) || 140, borderRadius: Number(radius) || 0, backgroundColor: t.surface };
  const key = String(src || '').replace(/^\\/+/, '');
  const localAsset = LOCAL_ASSETS[key] || LOCAL_ASSETS['/' + key];
  if (localAsset) return <Image source={localAsset} resizeMode={fit} style={[box, style]} />;
  if (!src || !/^https?:\\/\\//i.test(String(src))) return <View style={[box, style]} />;
  return <Image source={{ uri: String(src) }} resizeMode={fit} style={[box, style]} />;
}

export function EdgeCarousel({ gap = 12, style, children }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={{ gap, paddingHorizontal: 4 }}>
      {children}
    </ScrollView>
  );
}

export function EdgeAccordion({ title = '', defaultOpen = false, style, children }) {
  const t = getTheme();
  const [open, setOpen] = useState(Boolean(defaultOpen));
  return (
    <View style={[s.card, { backgroundColor: t.card, borderColor: t.border }, style]}>
      <Pressable onPress={() => setOpen(!open)} style={s.accordionHead}>
        <Text style={[s.cardTitle, { color: t.fg, marginBottom: 0 }]}>{title}</Text>
        <EdgeIcon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={t.muted} />
      </Pressable>
      {open ? <View style={{ marginTop: 10 }}>{children}</View> : null}
    </View>
  );
}

export function EdgeActivityIndicator({ size = 'small', color, style }) {
  const t = getTheme();
  return <ActivityIndicator size={size} color={color || t.accent} style={style} />;
}

export function EdgeProgressBar({ value = 0, max = 100, color, style }) {
  const t = getTheme();
  const pct = Math.max(0, Math.min(100, (Number(value) / Math.max(1, Number(max))) * 100));
  return (
    <View style={[s.progressTrack, { backgroundColor: t.surface }, style]}>
      <View style={[s.progressFill, { width: \`\${pct}%\`, backgroundColor: color || t.accent }]} />
    </View>
  );
}

export function EdgeShape({ shape = 'rect', width = 48, height = 48, color, radius = 10, style }) {
  const t = getTheme();
  const r = shape === 'circle' ? Math.max(width, height) / 2 : shape === 'pill' ? 999 : radius;
  return <View style={[{ width, height, backgroundColor: color || t.accent, borderRadius: r }, style]} />;
}

export function EdgeCanvas({ width = '100%', height = 180, backgroundColor, style, children }) {
  const t = getTheme();
  return <View style={[{ width, height, backgroundColor: backgroundColor || t.surface, borderRadius: 14, overflow: 'hidden' }, style]}>{children}</View>;
}

export function EdgeMap({ lat = 0, lng = 0, label = 'Location', height = 180, style }) {
  const t = getTheme();
  const url = \`https://maps.google.com/?q=\${lat},\${lng}\`;
  return (
    <Pressable onPress={() => Linking.openURL(url)} style={[s.embedCard, { height, backgroundColor: t.card, borderColor: t.border }, style]}>
      <EdgeIcon name="map" size={26} color={t.accent} />
      <Text style={[s.cardTitle, { color: t.fg, marginTop: 6 }]}>{label}</Text>
      <Text style={[s.cardSub, { color: t.muted }]}>{lat}, {lng} · Tap to open in Maps</Text>
    </Pressable>
  );
}

export function EdgeWebView({ src = '', url = '', title = 'Web Content', height = 180, style }) {
  const t = getTheme();
  const target = src || url;
  return (
    <Pressable onPress={() => target && Linking.openURL(target)} style={[s.embedCard, { height, backgroundColor: t.card, borderColor: t.border }, style]}>
      <EdgeIcon name="globe" size={26} color={t.accent} />
      <Text style={[s.cardTitle, { color: t.fg, marginTop: 6 }]}>{title}</Text>
      <Text style={[s.cardSub, { color: t.muted }]} numberOfLines={1}>{target || 'No URL provided'}</Text>
    </Pressable>
  );
}

export function EdgeAvatar({ src = '', name = '', size = 44, style }) {
  const t = getTheme();
  const initials = String(name).trim().split(/\\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase() || '?';
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (src) return <Image source={{ uri: src }} style={[box, style]} />;
  return (
    <View style={[s.avatar, box, { backgroundColor: t.accentSoft }, style]}>
      <Text style={[s.avatarText, { color: t.accent }]}>{initials}</Text>
    </View>
  );
}

const TOAST_TONES = {
  success: '#16A34A',
  danger: '#DC2626',
  error: '#DC2626',
  warning: '#D97706',
  info: '#2563EB',
};

export function EdgeToast({ visible = false, message = '', bg, color, radius, position = 'center', icon, tone, className, textClass, style, textStyle }) {
  const t = getTheme();
  if (!visible || !message) return null;
  const toastBg = bg || (tone && TOAST_TONES[String(tone).toLowerCase()]) || t.toastBg || t.fg;
  const toastFg = color || t.toastFg || '#FFFFFF';
  const posStyle = position === 'top'
    ? { justifyContent: 'flex-start', paddingTop: 56 }
    : position === 'bottom'
      ? { justifyContent: 'flex-end', paddingBottom: 88 }
      : { justifyContent: 'center' };
  return (
    <View pointerEvents="none" style={[s.toastWrap, posStyle]}>
      <View style={[s.toast, { backgroundColor: toastBg, flexDirection: 'row', alignItems: 'center', gap: 8 }, radius != null && { borderRadius: Number(radius) }, themeStyles && themeStyles['edge-toast'], pickThemeClass(className), style]}>
        {icon ? <EdgeIcon name={icon} size={17} color={toastFg} /> : null}
        <Text style={[s.toastText, { color: toastFg }, themeStyles && themeStyles['edge-toast-text'], pickThemeClass(textClass), textStyle]}>{message}</Text>
      </View>
    </View>
  );
}
`;
}

module.exports = { controlsAndDisplaySource };
