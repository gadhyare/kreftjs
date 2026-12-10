/*
 * Layout, Navigation, and Overlay Native Edge components (19 of 44).
 * Uses @expo/vector-icons (Ionicons) + live theme tokens from __scaffold.theme.
 */
'use strict';

function layoutAndNavSource() {
  return `
/* ---------- Layout & Containers ---------- */
export function EdgeShell({ top, bottom, scroll = true, bg, style, children }) {
  const t = getTheme();
  return (
    <View style={[s.shell, { backgroundColor: bg || t.bg }, style]}>
      {top || null}
      {top || bottom ? (
        scroll !== false
          ? <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} pinchGestureEnabled={false} maximumZoomScale={1} minimumZoomScale={1} bouncesZoom={false}>{children}</ScrollView>
          : <View style={{ flex: 1 }}>{children}</View>
      ) : children}
      {bottom || null}
    </View>
  );
}

export function EdgeRow({ gap = 10, align = 'center', justify = 'flex-start', wrap = false, style, children }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: align, justifyContent: justify, gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>
      {children}
    </View>
  );
}

export function EdgeColumn({ gap = 10, align = 'stretch', justify = 'flex-start', style, children }) {
  return (
    <View style={[{ flexDirection: 'column', alignItems: align, justifyContent: justify, gap }, style]}>
      {children}
    </View>
  );
}

export function EdgeStack({ style, children }) {
  return <View style={[{ position: 'relative' }, style]}>{children}</View>;
}

export function EdgeSpacer({ size, style }) {
  return <View style={[size != null ? { width: Number(size), height: Number(size) } : { flex: 1 }, style]} />;
}

export function EdgeDivider({ vertical = false, style }) {
  const t = getTheme();
  return <View style={[vertical ? s.dividerV : s.dividerH, { backgroundColor: t.border }, style]} />;
}

export function EdgeCard({ title = '', subtitle = '', bg, color, trailing, footer, style, children }) {
  const t = getTheme();
  const fgCol = color || t.fg;
  return (
    <View style={[s.card, { backgroundColor: bg || t.card, borderColor: t.border }, style]}>
      {trailing ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1 }}>
            {title ? <Text style={[s.cardTitle, { color: fgCol }]}>{title}</Text> : null}
            {subtitle ? <Text style={[s.cardSub, { color: color || t.muted }]}>{subtitle}</Text> : null}
          </View>
          {trailing}
        </View>
      ) : (
        <>
          {title ? <Text style={[s.cardTitle, { color: fgCol }]}>{title}</Text> : null}
          {subtitle ? <Text style={[s.cardSub, { color: color || t.muted }]}>{subtitle}</Text> : null}
        </>
      )}
      {children}
      {footer ? <View style={{ marginTop: 10 }}>{footer}</View> : null}
    </View>
  );
}

export function EdgeScrollView({ horizontal = false, style, contentStyle, children }) {
  return (
    <ScrollView horizontal={Boolean(horizontal)} showsHorizontalScrollIndicator={false} pinchGestureEnabled={false} maximumZoomScale={1} minimumZoomScale={1} bouncesZoom={false} style={style} contentContainerStyle={contentStyle}>
      {children}
    </ScrollView>
  );
}

export function EdgeRefreshable({ refreshing = false, onRefresh, style, children }) {
  return (
    <ScrollView
      pinchGestureEnabled={false}
      maximumZoomScale={1}
      minimumZoomScale={1}
      bouncesZoom={false}
      style={style}
      refreshControl={<RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} />}
    >
      {children}
    </ScrollView>
  );
}

export function EdgeLazyGrid({ columns = 2, gap = 12, style, children }) {
  const items = React.Children.toArray(children);
  const pct = \`\${Math.floor(100 / Math.max(1, Number(columns) || 2))}%\`;
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -gap / 2 }, style]}>
      {items.map((child, idx) => (
        <View key={idx} style={{ width: pct, padding: gap / 2 }}>{child}</View>
      ))}
    </View>
  );
}

export function EdgeVirtualList({ items = [], renderItem, keyExtractor, style, children }) {
  if (Array.isArray(items) && items.length > 0 && typeof renderItem === 'function') {
    return (
      <FlatList
        data={items}
        renderItem={({ item, index }) => renderItem(item, index)}
        keyExtractor={keyExtractor || ((item, idx) => String((item && item.id) ?? idx))}
        style={style}
      />
    );
  }
  return <ScrollView style={style} contentContainerStyle={s.list}>{children}</ScrollView>;
}

export function EdgeList({ style, children }) {
  return <ScrollView style={style} contentContainerStyle={s.list}>{children}</ScrollView>;
}

export function KreftLink({ to = '/', onPress, style, children }) {
  const t = getTheme();
  return (
    <Pressable
      onPress={() => {
        if (onPress) onPress();
        // https:, mailto:, tel: … open outside the app; a path opens a screen.
        else if (/^[a-z][a-z0-9+.-]*:/i.test(String(to))) Linking.openURL(String(to));
        else if (globalThis.$router) globalThis.$router.go(to);
      }}
      style={({ pressed }) => [pressed && s.pressedScale, style]}
    >
      {typeof children === 'string' || typeof children === 'number'
        ? <Text style={{ color: t.accent, fontWeight: '600', fontSize: 15 }}>{children}</Text>
        : children}
    </Pressable>
  );
}

export function KreftView({ style, children }) {
  return <View style={[{ flex: 1 }, style]}>{children}</View>;
}

export function KreftWait({ children }) {
  return <View>{children}</View>;
}

/* ---------- Navigation & Overlays ---------- */
function resolveShadow(shadow, defaultOn = false) {
  if (shadow === false || shadow === 'none') {
    return { shadowOpacity: 0, shadowRadius: 0, elevation: 0 };
  }
  if (!shadow && !defaultOn) {
    return { shadowOpacity: 0, shadowRadius: 0, elevation: 0 };
  }
  if (shadow === 'sm') {
    return { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 3 };
  }
  if (shadow === 'lg') {
    return { shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 24, elevation: 12 };
  }
  if (shadow && typeof shadow === 'object') {
    return {
      shadowColor: shadow.color || '#000',
      shadowOffset: { width: Number(shadow.offsetX || 0), height: Number(shadow.offsetY ?? 6) },
      shadowOpacity: shadow.opacity != null ? Number(shadow.opacity) : 0.14,
      shadowRadius: shadow.radius != null ? Number(shadow.radius) : 14,
      elevation: shadow.elevation != null ? Number(shadow.elevation) : 8,
    };
  }
  return { shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.12, shadowRadius: 14, elevation: 6 };
}

// The circle behind a top-bar button (menu, back, an action). On the theme's own bar it is the card colour. On a bar a
// page coloured itself (bg) it is a see-through tint of the text colour, so a white icon on a dark bar is not drawn on
// a white circle.
function barButtonFill(bg, fg, cardColor) {
  if (!bg) return cardColor;
  return isLightColor(fg) ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.06)';
}

// True for a colour lighter than mid-grey. Reads #rgb, #rrggbb, #rrggbbaa, rgb() and rgba(); anything else counts as dark.
function isLightColor(color) {
  const c = String(color || '').trim().toLowerCase();
  let rgb = null;
  if (c.startsWith('#') && [4, 7, 9].includes(c.length)) {
    const hex = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1, 7);
    rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  } else if (c.startsWith('rgb') && c.includes('(') && c.endsWith(')')) {
    rgb = c.slice(c.indexOf('(') + 1, -1).split(',').slice(0, 3).map((x) => parseFloat(x));
  }
  if (!rgb || rgb.length < 3 || rgb.some((x) => Number.isNaN(x))) return false;
  return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 >= 0.5;
}

export function EdgeTopBar({
  title = '', subtitle = '', left, right, bg, fg, subtitleColor, border = true, borderColor,
  align = 'center', height, radius, titleSize, subtitleSize, shadow = false,
  menu = false, onMenu = null, back = false, onBack = null, menuIcon = 'menu', backIcon = 'arrow-back',
  actions = [], safeArea = true,
  className, titleClass, subtitleClass, style, titleStyle, subtitleStyle, children,
}) {
  const t = getTheme();
  const barBg = bg || t.topBg || t.bg;
  const barFg = fg || t.topFg || t.fg;
  const subFg = subtitleColor || t.muted;
  // The bar reaches up under the status bar in its own colour, and the status-bar icons follow that colour.
  // safeArea={false} is for a bar that is not at the top of the screen (one inside a full-screen modal).
  const insets = useSafeAreaInsets();
  const fillsTop = safeArea !== false;
  const topPad = fillsTop ? insets.top : 0;
  useEffect(() => (fillsTop ? __topBars.claim(barBg) : undefined), [fillsTop, barBg]);
  const isLeft = align === 'left' || align === 'start';
  // A developer's own top bar can show the menu/back button itself: menu opens the drawer
  // (pass onMenu) and back goes to the previous screen. left still wins when both are given.
  const actionStyle = { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: barButtonFill(bg, barFg, t.card) };
  const actionList = Array.isArray(actions) ? actions.filter(Boolean) : [];
  const rightNode = right || (actionList.length ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {actionList.map((act, idx) => (
        <Pressable
          key={act.id || act.icon || String(idx)}
          accessibilityRole="button"
          accessibilityLabel={act.label || act.icon || 'Action'}
          onPress={() => {
            if (typeof act.onTap === 'function') act.onTap();
            else if (act.to && globalThis.$router) globalThis.$router.go(act.to);
          }}
          style={actionStyle}
        >
          <EdgeIcon name={act.icon || 'ellipsis'} size={act.iconSize || 20} color={act.color || barFg} />
          {act.badge ? <View style={{ position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: '#E11D48' }} /> : null}
        </Pressable>
      ))}
    </View>
  ) : null);
  const leftNode = left || (back ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={() => { if (typeof onBack === 'function') onBack(); else if (globalThis.$router) globalThis.$router.back(); }}
      style={actionStyle}
    >
      <EdgeIcon name={backIcon} size={20} color={barFg} />
    </Pressable>
  ) : menu ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Menu"
      onPress={() => { if (typeof onMenu === 'function') onMenu(); }}
      style={actionStyle}
    >
      <EdgeIcon name={menuIcon} size={21} color={barFg} />
    </Pressable>
  ) : null);
  return (
    <View
      style={[
        s.header,
        { backgroundColor: barBg, borderBottomColor: borderColor || t.border },
        border === false && { borderBottomWidth: 0 },
        topPad > 0 && { paddingTop: 12 + topPad },
        height != null && { minHeight: Number(height) + topPad },
        radius != null && { borderBottomLeftRadius: Number(radius), borderBottomRightRadius: Number(radius) },
        resolveShadow(shadow, false),
        themeStyles && themeStyles['edge-top-bar'],
        pickThemeClass(className),
        style,
      ]}
    >
      {leftNode ? <View style={s.headerSide}>{leftNode}</View> : (!isLeft ? <View style={s.headerSide} /> : null)}
      <View style={[s.headerCenter, isLeft && { alignItems: 'flex-start', paddingLeft: leftNode ? 8 : 0 }]}>
        {title ? <Text style={[s.headerTitle, { color: barFg }, titleSize != null && { fontSize: Number(titleSize) }, themeStyles && themeStyles['edge-top-title'], pickThemeClass(titleClass), titleStyle]} numberOfLines={1}>{title}</Text> : null}
        {subtitle ? <Text style={[s.headerSub, { color: subFg }, subtitleSize != null && { fontSize: Number(subtitleSize) }, themeStyles && themeStyles['edge-top-subtitle'], pickThemeClass(subtitleClass), subtitleStyle]} numberOfLines={1}>{subtitle}</Text> : null}
        {children}
      </View>
      {rightNode ? <View style={[s.headerSide, s.headerRight]}>{rightNode}</View> : (!isLeft ? <View style={[s.headerSide, s.headerRight]} /> : null)}
    </View>
  );
}
export const EdgeHeader = EdgeTopBar;

function resolveItemTarget(item) {
  if (!item) return '';
  const raw = item.to || item.name || '';
  if (!raw) return '';
  return globalThis.$router && typeof globalThis.$router.resolve === 'function'
    ? globalThis.$router.resolve(raw)
    : raw;
}

export function EdgeBottomNav({
  items = [], active = '', onSelect, variant = '', floating = false, overlay, indicator = 'pill',
  labels = 'always', iconStyle = 'auto', animation = 'spring', scrollable = false, layout = 'vertical',
  border = true, borderColor, shadow, back = false, backLabel = 'Back', backIcon = 'back',
  bg, fg, activeColor, activeIconColor, activeLabelColor, indicatorColor, notchColor, bubbleBg, bubbleSize,
  height, width, radius, iconSize, badgeBg, badgeColor,
  className, wrapClass, itemClass, labelClass, bubbleClass,
  style, wrapStyle, itemStyle, labelStyle, bubbleStyle,
}) {
  const t = getTheme();
  const rawItems = Array.isArray(items) ? items : [];
  const navItems = back && !rawItems.some((it) => it && (it.id === 'back' || it.isBack))
    ? [
        ...rawItems,
        typeof back === 'object'
          ? Object.assign({ id: 'back', isBack: true, label: 'Back', icon: 'back', onTap: () => globalThis.$router && globalThis.$router.back() }, back)
          : { id: 'back', isBack: true, label: backLabel || 'Back', icon: backIcon || 'back', onTap: () => globalThis.$router && globalThis.$router.back() },
      ]
    : rawItems;
  const [localActive, setLocalActive] = useState(active);
  const popAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => { setLocalActive(active); }, [active]);
  const currentActive = localActive || active;
  useEffect(() => {
    if (animation === 'none' || animation === false) {
      popAnim.setValue(1);
      return;
    }
    popAnim.setValue(0);
    if (animation === 'scale' || animation === 'fade' || animation === 'lift') {
      Animated.timing(popAnim, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.spring(popAnim, {
        toValue: 1,
        friction: 6,
        tension: 140,
        useNativeDriver: true,
      }).start();
    }
  }, [currentActive, animation]);

  const barBg = bg || t.bottomBg || t.card;
  const activeCol = activeColor || t.bottomActive || t.accent;
  const activeIconCol = activeIconColor || activeCol;
  const idleCol = fg || t.bottomFg || t.muted;
  const pillBg = indicatorColor || t.bottomIndicator || t.accentSoft;
  const isWave = variant === 'wave';
  const isCurved = variant === 'curved' || variant === 'notch' || isWave;
  const isCapsule = variant === 'capsule' || variant === 'pill' || variant === 'dark';
  const isExpand = variant === 'expand' || variant === 'shift';
  const isCenterCutout = variant === 'center-cutout';
  const isCenterAction = variant === 'center-action' || variant === 'action-center' || isCenterCutout;
  const isGlass = variant === 'glass';
  const isLine = variant === 'line';
  const isMinimal = variant === 'minimal';
  const isFloatingBar = Boolean(floating || variant === 'floating' || isGlass || (isExpand && floating !== false));
  const isOverlay = overlay !== undefined ? Boolean(overlay) : isFloatingBar;
  const overlayWrapStyle = isOverlay ? { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 30 } : null;
  const isCurvedFlush = isWave || (isCurved && floating === false);
  const effectiveIndicator = isMinimal ? 'none' : isLine ? 'line' : indicator;
  const centerIdx = isCenterAction
    ? (navItems.findIndex((it) => it && (it.center || it.icon === 'plus')) >= 0
      ? navItems.findIndex((it) => it && (it.center || it.icon === 'plus'))
      : Math.floor(navItems.length / 2))
    : -1;
  const ringBg = notchColor || (isCurvedFlush ? barBg : activeCol);
  const innerBubbleBg = bubbleBg || (isCurvedFlush ? activeCol : barBg);
  const bSize = Number(bubbleSize) || 50;
  const rSize = bSize + 12;
  const iSize = Number(iconSize) || (isCurved ? 22 : 20);
  const barWidthStyle = width != null ? { width: typeof width === 'string' && /%$/.test(width.trim()) ? width.trim() : Number(width), alignSelf: 'center' } : null;
  const barShadow = (!isCurved && !isCapsule && !isFloatingBar)
    ? { shadowOpacity: 0, shadowRadius: 0, elevation: 0 }
    : resolveShadow(shadow, true);
  // An edge-to-edge bar reaches down under the home indicator in its own colour; a floating one leaves the
  // page colour there. While it is on screen the app adds no strip of its own (see __bottomBars).
  const insets = useSafeAreaInsets();
  const isFlush = (!isCurved || isCurvedFlush) && !isCapsule && !isFloatingBar;
  useEffect(() => (isFlush ? __bottomBars.claim() : undefined), [isFlush]);
  // its height on screen, so <edge-fab> sits above it (EdgeFabHost); 0 again when it leaves
  const reportHeight = (e) => __bottomBars.setHeight(e.nativeEvent.layout.height);
  useEffect(() => () => __bottomBars.setHeight(0), []);
  const labelsOff = labels === false || labels === 'false' || labels === 'never' || labels === 'none' || labels === 'hide';
  const showLabelFor = (isActive) => !labelsOff && (labels !== 'active' || isActive);
  const resolveFilled = (isActive, defaultWhenActive = true) => {
    if (iconStyle === 'outline') return false;
    if (iconStyle === 'filled') return true;
    return defaultWhenActive ? isActive : false;
  };
  const renderIconNode = (item, isActive, size, color, defaultFilled = true) => {
    const avatarSrc = item.avatar || item.src;
    if (avatarSrc) {
      const src = typeof avatarSrc === 'string'
        ? (/^(https?:|file:|data:)/i.test(avatarSrc) ? { uri: avatarSrc } : (LOCAL_ASSETS[avatarSrc] || { uri: avatarSrc }))
        : avatarSrc;
      const dim = size + 4;
      return (
        <Image
          source={src}
          style={{
            width: dim,
            height: dim,
            borderRadius: dim / 2,
            borderWidth: isActive ? 2 : 1,
            borderColor: isActive ? activeIconCol : t.border,
          }}
        />
      );
    }
    if (!item.icon) return null;
    const iconEl = <EdgeIcon name={item.icon} filled={resolveFilled(isActive, defaultFilled)} size={size} color={color} />;
    if (iconStyle === 'duotone' || iconStyle === 'tinted') {
      const box = size + 12;
      return (
        <View style={{ width: box, height: box, borderRadius: box / 2, backgroundColor: isActive ? pillBg : t.surface, alignItems: 'center', justifyContent: 'center' }}>
          {iconEl}
        </View>
      );
    }
    return iconEl;
  };
  const bubbleAnimStyle = animation === 'none' || animation === false ? null : (
    animation === 'fade'
      ? { opacity: popAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }
      : animation === 'scale'
        ? { transform: [{ scale: popAnim.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) }] }
        : {
            transform: [
              { translateY: popAnim.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
              { scale: popAnim.interpolate({ inputRange: [0, 1], outputRange: [0.76, 1] }) },
            ],
          }
  );
  const capsuleScaleStyle = animation === 'none' || animation === false ? null : (
    animation === 'fade'
      ? { opacity: popAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }
      : { transform: [{ scale: popAnim.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1] }) }] }
  );
  const itemActiveAnimStyle = animation === 'none' || animation === false ? null : (
    animation === 'lift'
      ? { transform: [{ translateY: popAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }
      : animation === 'fade'
        ? { opacity: popAnim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }
        : animation === 'scale' || animation === 'spring'
          ? { transform: [{ scale: popAnim.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }] }
          : null
  );

  if (isCapsule) {
    const capBg = bg || t.bottomBg || '#26262C';
    const capIdleBg = bubbleBg || 'rgba(255,255,255,0.07)';
    const capIdleFg = fg || t.bottomFg || '#E2E8F0';
    const capActiveBg = activeColor || t.bottomActive || '#7C6CF2';
    const bDim = Number(bubbleSize) || 48;
    return (
      <View pointerEvents="box-none" onLayout={reportHeight} style={[s.tabBarCapsuleWrap, themeStyles && themeStyles['edge-bottom-wrap'], pickThemeClass(wrapClass), wrapStyle]}>
        <View
          style={[
            s.tabBarCapsule,
            { backgroundColor: capBg },
            border === true && borderColor ? { borderWidth: 1, borderColor } : null,
            barWidthStyle,
            radius != null && { borderRadius: Number(radius) },
            barShadow,
            themeStyles && themeStyles['edge-bottom-bar'],
            pickThemeClass(className),
            style,
          ]}
        >
          {navItems.map((item, idx) => {
            const target = resolveItemTarget(item);
            const id = item.id || target || item.label || String(idx);
            const isBack = id === 'back' || Boolean(item.isBack);
            const isActive = !isBack && (id === currentActive || (target && target === currentActive));
            const itemIconSize = Number(item.iconSize) || Number(iconSize) || 21;
            const hasBadge = item.badge !== undefined && item.badge !== null && item.badge !== '' && item.badge !== false && item.badge !== 0;
            const inner = (
              <>
                {item.icon ? (
                  <EdgeIcon name={item.icon} filled={false} size={itemIconSize} color={isActive ? '#FFFFFF' : capIdleFg} />
                ) : null}
                {hasBadge ? (
                  <View style={[s.tabBadge, { top: 4, right: 4 }, badgeBg && { backgroundColor: badgeBg }]}>
                    <Text style={[s.tabBadgeText, badgeColor && { color: badgeColor }]}>{String(item.badge)}</Text>
                  </View>
                ) : null}
              </>
            );
            return (
              <Pressable
                key={id}
                onPress={() => {
                  if (!isBack) setLocalActive(target || id);
                  if (typeof item.onTap === 'function') item.onTap();
                  else if (isBack && globalThis.$router) globalThis.$router.back();
                  else if (onSelect) onSelect(target || id, item);
                  else if (target && globalThis.$router) globalThis.$router.go(target);
                }}
                style={({ pressed }) => [pressed && s.pressedScale]}
              >
                {isActive ? (
                  <Animated.View
                    style={[
                      s.tabCapsuleBtn,
                      { width: bDim, height: bDim, borderRadius: bDim / 2, backgroundColor: capActiveBg },
                      capsuleScaleStyle,
                      pickThemeClass(bubbleClass),
                      bubbleStyle,
                    ]}
                  >
                    {inner}
                  </Animated.View>
                ) : (
                  <View
                    style={[
                      s.tabCapsuleBtn,
                      { width: bDim, height: bDim, borderRadius: bDim / 2, backgroundColor: capIdleBg },
                      themeStyles && themeStyles['edge-bottom-item'],
                      pickThemeClass(itemClass),
                      itemStyle,
                    ]}
                  >
                    {inner}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  if (isExpand) {
    const pillActiveBg = bubbleBg || activeCol;
    const pillActiveFg = activeLabelColor || '#FFFFFF';
    const pillActiveIconFg = activeIconColor || '#FFFFFF';
    const barContent = navItems.map((item, idx) => {
      const target = resolveItemTarget(item);
      const id = item.id || target || item.label || String(idx);
      const isBack = id === 'back' || Boolean(item.isBack);
      const isActive = !isBack && (id === currentActive || (target && target === currentActive));
      const itemIconSize = Number(item.iconSize) || iSize;
      const hasBadge = item.badge !== undefined && item.badge !== null && item.badge !== '' && item.badge !== false && item.badge !== 0;
      const onPressItem = () => {
        if (!isBack) setLocalActive(target || id);
        if (typeof item.onTap === 'function') item.onTap();
        else if (isBack && globalThis.$router) globalThis.$router.back();
        else if (onSelect) onSelect(target || id, item);
        else if (target && globalThis.$router) globalThis.$router.go(target);
      };
      return (
        <Pressable
          key={id}
          onPress={onPressItem}
          style={({ pressed }) => [
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: isActive ? 16 : 12,
              paddingVertical: 10,
              borderRadius: 999,
              gap: 8,
            },
            !scrollable && !isActive && { flex: 1 },
            themeStyles && themeStyles['edge-bottom-item'],
            pickThemeClass(itemClass),
            pickThemeClass(item.class || item.className),
            itemStyle,
            item.style,
            pressed && s.pressedScale,
          ]}
        >
          {isActive ? (
            <Animated.View
              style={[
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 999,
                  backgroundColor: pillActiveBg,
                  gap: 8,
                },
                capsuleScaleStyle,
                pickThemeClass(bubbleClass),
                bubbleStyle,
              ]}
            >
              <View style={{ position: 'relative' }}>
                {renderIconNode(item, true, itemIconSize, pillActiveIconFg, false)}
                {hasBadge ? (
                  <View style={[s.tabBadge, badgeBg && { backgroundColor: badgeBg }]}>
                    <Text style={[s.tabBadgeText, badgeColor && { color: badgeColor }]}>{String(item.badge)}</Text>
                  </View>
                ) : null}
              </View>
              {!labelsOff && (item.label || id) ? (
                <Text numberOfLines={1} style={[s.tabLabel, { color: pillActiveFg, fontSize: 13, fontWeight: '700' }, themeStyles && themeStyles['edge-bottom-label'], pickThemeClass(labelClass), labelStyle]}>
                  {item.label || id}
                </Text>
              ) : null}
            </Animated.View>
          ) : (
            <View style={{ position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
              {renderIconNode(item, false, itemIconSize, idleCol, false)}
              {hasBadge ? (
                <View style={[s.tabBadge, badgeBg && { backgroundColor: badgeBg }]}>
                  <Text style={[s.tabBadgeText, badgeColor && { color: badgeColor }]}>{String(item.badge)}</Text>
                </View>
              ) : null}
            </View>
          )}
        </Pressable>
      );
    });
    return (
      <View pointerEvents="box-none" onLayout={reportHeight} style={[isFloatingBar ? s.tabBarWrap : null, overlayWrapStyle, themeStyles && themeStyles['edge-bottom-wrap'], pickThemeClass(wrapClass), wrapStyle]}>
        <View
          style={[
            s.tabBar,
            { backgroundColor: barBg, borderColor: borderColor || t.border },
            isFloatingBar && s.tabBarFloating,
            isFlush && insets.bottom > 0 && { paddingBottom: 8 + insets.bottom },
            border === false && { borderWidth: 0, borderTopWidth: 0 },
            height != null && { minHeight: Number(height) },
            barWidthStyle,
            radius != null && { borderRadius: Number(radius) },
            barShadow,
            themeStyles && themeStyles['edge-bottom-bar'],
            pickThemeClass(className),
            style,
          ]}
        >
          {scrollable ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {barContent}
            </ScrollView>
          ) : barContent}
        </View>
      </View>
    );
  }

  if (isCurved) {
    return (
      <View onLayout={reportHeight} style={[isCurvedFlush ? { paddingTop: 18, overflow: 'visible' } : s.tabBarCurvedWrap, themeStyles && themeStyles['edge-bottom-wrap'], pickThemeClass(wrapClass), wrapStyle]}>
        <View
          style={[
            s.tabBarCurved,
            { backgroundColor: barBg, borderColor: borderColor || t.border },
            isCurvedFlush && { borderRadius: 0, borderTopWidth: border === false ? 0 : 1, paddingBottom: 10 + (insets.bottom > 0 ? insets.bottom : 0) },
            border === false && { borderWidth: 0, borderTopWidth: 0 },
            height != null && { minHeight: Number(height) },
            barWidthStyle,
            radius != null && { borderRadius: Number(radius) },
            barShadow,
            themeStyles && themeStyles['edge-bottom-bar'],
            pickThemeClass(className),
            style,
          ]}
        >
          {navItems.map((item, idx) => {
            const target = resolveItemTarget(item);
            const id = item.id || target || item.label || String(idx);
            const isBack = id === 'back' || Boolean(item.isBack);
            const isActive = !isBack && (id === currentActive || (target && target === currentActive));
            const itemIconSize = Number(item.iconSize) || iSize;
            const hasBadge = item.badge !== undefined && item.badge !== null && item.badge !== '' && item.badge !== false && item.badge !== 0;
            const activeBubbleIconCol = activeIconColor || (isCurvedFlush ? '#FFFFFF' : activeCol);
            return (
              <Pressable
                key={id}
                onPress={() => {
                  if (!isBack) setLocalActive(target || id);
                  if (typeof item.onTap === 'function') item.onTap();
                  else if (isBack && globalThis.$router) globalThis.$router.back();
                  else if (onSelect) onSelect(target || id, item);
                  else if (target && globalThis.$router) globalThis.$router.go(target);
                }}
                style={({ pressed }) => [s.tabItemCurved, themeStyles && themeStyles['edge-bottom-item'], pickThemeClass(itemClass), pickThemeClass(item.class || item.className), itemStyle, item.style, pressed && s.pressedScale]}
              >
                {isActive ? (
                  <Animated.View
                    style={[
                      s.tabCurvedNotch,
                      { width: rSize, height: rSize, borderRadius: rSize / 2, marginTop: -(rSize * 0.61), backgroundColor: ringBg },
                      isCurvedFlush && { width: rSize + 8, height: rSize + 8, borderRadius: (rSize + 8) / 2, shadowOpacity: 0, elevation: 0 },
                      bubbleAnimStyle,
                    ]}
                  >
                    <View
                      style={[
                        s.tabCurvedBubble,
                        { width: bSize, height: bSize, borderRadius: bSize / 2, backgroundColor: innerBubbleBg },
                        isCurvedFlush && { shadowColor: innerBubbleBg, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 6 },
                        pickThemeClass(bubbleClass),
                        bubbleStyle,
                      ]}
                    >
                      {renderIconNode(item, true, itemIconSize + 1, activeBubbleIconCol, true)}
                      {hasBadge ? (
                        <View style={[s.tabBadge, { top: 4, right: 4 }, badgeBg && { backgroundColor: badgeBg }]}>
                          <Text style={[s.tabBadgeText, badgeColor && { color: badgeColor }]}>{String(item.badge)}</Text>
                        </View>
                      ) : null}
                    </View>
                  </Animated.View>
                ) : (
                  <View style={s.tabCurvedIconSlot}>
                    {renderIconNode(item, false, itemIconSize, idleCol, false)}
                    {hasBadge ? (
                      <View style={[s.tabBadge, badgeBg && { backgroundColor: badgeBg }]}>
                        <Text style={[s.tabBadgeText, badgeColor && { color: badgeColor }]}>{String(item.badge)}</Text>
                      </View>
                    ) : null}
                  </View>
                )}
                {showLabelFor(isActive) ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      s.tabLabel,
                      { color: isActive ? (activeLabelColor || (isCurvedFlush ? activeCol : t.fg)) : idleCol, marginTop: isActive ? 4 : 3 },
                      isActive && { fontWeight: '700' },
                      themeStyles && themeStyles['edge-bottom-label'],
                      pickThemeClass(labelClass),
                      labelStyle,
                    ]}
                  >
                    {item.label || id}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  const isHorizontal = layout === 'horizontal';
  const renderedItems = navItems.map((item, idx) => {
    const target = resolveItemTarget(item);
    const id = item.id || target || item.label || String(idx);
    const isBack = id === 'back' || Boolean(item.isBack);
    const isCenter = idx === centerIdx;
    const isActive = !isBack && !isCenter && (id === currentActive || (target && target === currentActive));
    const itemIconSize = Number(item.iconSize) || iSize;
    const hasBadge = item.badge !== undefined && item.badge !== null && item.badge !== '' && item.badge !== false && item.badge !== 0;
    if (isCenter) {
      const cSize = Number(bubbleSize) || (isCenterCutout ? 62 : 56);
      const cBg = bubbleBg || activeCol;
      const cIconSize = Number(item.iconSize) || Number(iconSize) || (isCenterCutout ? 22 : 24);
      const archSize = cSize + 26;
      const cutoutRing = notchColor || t.bg;
      return (
        <Pressable
          key={id}
          onPress={() => {
            if (typeof item.onTap === 'function') item.onTap();
            else if (onSelect) onSelect(target || id, item);
            else if (target && globalThis.$router) globalThis.$router.go(target);
          }}
          style={({ pressed }) => [
            s.tabItem,
            { overflow: 'visible', paddingVertical: 0, justifyContent: 'center', position: 'relative' },
            scrollable && { flex: 0, minWidth: 76 },
            themeStyles && themeStyles['edge-bottom-item'],
            pickThemeClass(itemClass),
            pickThemeClass(item.class || item.className),
            itemStyle,
            item.style,
            pressed && s.pressedScale,
          ]}
        >
          {isCenterCutout ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: -22,
                width: cSize + 12,
                height: cSize + 12,
                borderRadius: (cSize + 12) / 2,
                backgroundColor: cutoutRing,
              }}
            />
          ) : (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: -18,
                width: archSize,
                height: archSize,
                borderRadius: archSize / 2,
                backgroundColor: isGlass ? (bg || 'rgba(255,255,255,0.86)') : barBg,
              }}
            />
          )}
          <View
            style={[
              {
                width: cSize,
                height: cSize,
                borderRadius: cSize / 2,
                marginTop: isCenterCutout ? -20 : -6,
                backgroundColor: cBg,
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: cBg,
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.22,
                shadowRadius: 8,
                elevation: 5,
              },
              pickThemeClass(bubbleClass),
              bubbleStyle,
            ]}
          >
            {renderIconNode(item, true, cIconSize, activeIconColor || '#FFFFFF', true)}
            {isCenterCutout && !labelsOff && item.label ? (
              <Text numberOfLines={1} style={[s.tabLabel, { color: activeLabelColor || '#FFFFFF', fontSize: 10, fontWeight: '700', marginTop: 1 }, themeStyles && themeStyles['edge-bottom-label'], pickThemeClass(labelClass), labelStyle]}>
                {item.label}
              </Text>
            ) : null}
          </View>
          {!isCenterCutout && showLabelFor(true) && item.label ? (
            <Text numberOfLines={1} style={[s.tabLabel, { color: activeLabelColor || activeCol, fontWeight: '700', marginTop: 2 }, themeStyles && themeStyles['edge-bottom-label'], pickThemeClass(labelClass), labelStyle]}>
              {item.label}
            </Text>
          ) : null}
        </Pressable>
      );
    }
    const isTopLine = effectiveIndicator === 'line' || effectiveIndicator === 'top-line';
    const isBottomLine = effectiveIndicator === 'bottom-line';
    const isDot = effectiveIndicator === 'dot';
    const isBox = effectiveIndicator === 'box' || effectiveIndicator === 'tile';
    const iconSlot = (
      <View style={{ height: iSize, alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        {renderIconNode(item, isActive, itemIconSize, isActive ? activeIconCol : idleCol, true)}
        {hasBadge ? (
          <View style={[s.tabBadge, badgeBg && { backgroundColor: badgeBg }]}>
            <Text style={[s.tabBadgeText, badgeColor && { color: badgeColor }]}>{String(item.badge)}</Text>
          </View>
        ) : null}
      </View>
    );
    return (
      <Pressable
        key={id}
        onPress={() => {
          if (!isBack) setLocalActive(target || id);
          if (typeof item.onTap === 'function') item.onTap();
          else if (isBack && globalThis.$router) globalThis.$router.back();
          else if (onSelect) onSelect(target || id, item);
          else if (target && globalThis.$router) globalThis.$router.go(target);
        }}
        style={({ pressed }) => [
          s.tabItem,
          isHorizontal && { flexDirection: 'row', gap: 6 },
          scrollable && { flex: 0, minWidth: 72 },
          effectiveIndicator === 'pill' && isActive && { backgroundColor: pillBg, borderRadius: 999 },
          isBox && isActive && { backgroundColor: pillBg, borderRadius: 14 },
          isTopLine && isActive && { borderTopWidth: 2.5, borderTopColor: activeCol },
          themeStyles && themeStyles['edge-bottom-item'],
          pickThemeClass(itemClass),
          pickThemeClass(item.class || item.className),
          itemStyle,
          item.style,
          pressed && s.pressedScale,
        ]}
      >
        {isDot && isActive ? (
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: activeCol, marginBottom: 3 }} />
        ) : null}
        {isActive && itemActiveAnimStyle ? (
          <Animated.View style={itemActiveAnimStyle}>{iconSlot}</Animated.View>
        ) : iconSlot}
        {showLabelFor(isActive) ? (
          <Text numberOfLines={1} style={[s.tabLabel, { color: isActive ? (activeLabelColor || activeCol) : idleCol }, isActive && { fontWeight: '700' }, themeStyles && themeStyles['edge-bottom-label'], pickThemeClass(labelClass), labelStyle]}>
            {item.label || id}
          </Text>
        ) : null}
        {isBottomLine && isActive ? (
          <View style={{ width: 22, height: 3, borderRadius: 999, backgroundColor: activeCol, marginTop: 4 }} />
        ) : null}
      </Pressable>
    );
  });

  return (
    <View pointerEvents="box-none" onLayout={reportHeight} style={[isFloatingBar ? s.tabBarWrap : null, overlayWrapStyle, isCenterAction && { overflow: 'visible' }, themeStyles && themeStyles['edge-bottom-wrap'], pickThemeClass(wrapClass), wrapStyle]}>
      <View
        style={[
          s.tabBar,
          { backgroundColor: isGlass ? (bg || 'rgba(255,255,255,0.86)') : barBg, borderColor: borderColor || (isGlass ? 'rgba(255,255,255,0.6)' : t.border) },
          isCenterAction && { alignItems: 'center', overflow: 'visible' },
          isFloatingBar && s.tabBarFloating,
          isFlush && insets.bottom > 0 && { paddingBottom: 8 + insets.bottom },
          (border === false || isMinimal) && { borderWidth: 0, borderTopWidth: 0 },
          height != null && { minHeight: Number(height) },
          barWidthStyle,
          radius != null && { borderRadius: Number(radius) },
          barShadow,
          themeStyles && themeStyles['edge-bottom-bar'],
          pickThemeClass(className),
          style,
        ]}
      >
        {scrollable ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', alignItems: 'center' }}>
            {renderedItems}
          </ScrollView>
        ) : renderedItems}
      </View>
    </View>
  );
}
export const EdgeTabBar = EdgeBottomNav;

export function EdgeSideNav({
  open = false, title = '', subtitle = '', items = [], active = '',
  side = 'left', width, radius, bg, fg, activeBg, activeColor, iconColor,
  backdropColor, closeBg, closeColor, itemRadius, header, footer = '',
  user = '', userSubtitle = '', avatar = '',
  searchable = false, searchPlaceholder = 'Search...', searchBg, searchColor, onSearchChange,
  className, titleClass, itemClass, labelClass, style, titleStyle, itemStyle, labelStyle,
  onSelect, onClose, children,
}) {
  const t = getTheme();
  const [query, setQuery] = useState('');
  const navItems = Array.isArray(items) ? items : [];
  const hasSearch = Boolean(searchable && !isHiddenFlag(searchable));
  const placeholderText = typeof searchable === 'string' && searchable !== 'true' && searchable !== 'show'
    ? searchable
    : searchPlaceholder;
  const qNorm = hasSearch ? query.trim().toLowerCase() : '';
  const filteredItems = qNorm
    ? navItems.filter((it) => {
        if (!it || it.divider || it.section) return false;
        const hay = \`\${it.label || ''} \${it.to || ''} \${it.name || ''}\`.toLowerCase();
        return hay.includes(qNorm);
      })
    : navItems;
  const drawerBg = bg || t.sideBg || t.card;
  const drawerFg = fg || t.sideFg || t.fg;
  const drawerActiveBg = activeBg || t.sideActiveBg || t.accentSoft;
  const drawerActiveFg = activeColor || t.sideActive || t.accent;
  const drawerIconFg = iconColor || (fg ? drawerFg : t.muted);
  const btnCloseBg = closeBg || (bg || t.sideBg ? 'rgba(255,255,255,0.12)' : t.surface);
  const btnCloseFg = closeColor || drawerFg;
  const inputBg = searchBg || (bg || t.sideBg ? 'rgba(255,255,255,0.09)' : t.surface);
  const inputFg = searchColor || drawerFg;
  const isRight = side === 'right' || side === 'end';
  const radiusStyle = radius != null
    ? (isRight
      ? { borderTopLeftRadius: Number(radius), borderBottomLeftRadius: Number(radius) }
      : { borderTopRightRadius: Number(radius), borderBottomRightRadius: Number(radius) })
    : null;
  return (
    <Modal visible={Boolean(open)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[s.drawerBackdrop, backdropColor && { backgroundColor: backdropColor }, isRight && { justifyContent: 'flex-end' }]} onPress={onClose}>
        <Pressable style={[s.drawerBody, { backgroundColor: drawerBg }, width != null && { width: Number(width) }, radiusStyle, themeStyles && themeStyles['edge-side-nav'], pickThemeClass(className), style]} onPress={() => {}}>
          <View style={s.drawerHead}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              {header || (user ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <EdgeAvatar src={avatar} name={user} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: drawerFg }}>{user}</Text>
                    {userSubtitle ? <Text style={{ fontSize: 12, color: drawerIconFg, marginTop: 2 }}>{userSubtitle}</Text> : null}
                  </View>
                </View>
              ) : (
                <>
                  {title ? <Text style={[s.drawerTitle, { color: drawerFg }, themeStyles && themeStyles['edge-side-title'], pickThemeClass(titleClass), titleStyle]}>{title}</Text> : null}
                  {subtitle ? <Text style={{ fontSize: 12, color: drawerIconFg, marginTop: 2 }}>{subtitle}</Text> : null}
                </>
              ))}
            </View>
            <Pressable onPress={onClose} style={[s.iconCircle, { backgroundColor: btnCloseBg }]}>
              <EdgeIcon name="close" size={18} color={btnCloseFg} />
            </Pressable>
          </View>
          {hasSearch ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: inputBg, borderRadius: 14, paddingHorizontal: 12, minHeight: 42, marginBottom: 14 }}>
              <EdgeIcon name="search" size={17} color={drawerIconFg} />
              <TextInput
                value={query}
                placeholder={placeholderText}
                placeholderTextColor={drawerIconFg}
                onChangeText={(txt) => {
                  setQuery(txt);
                  if (onSearchChange) onSearchChange(txt);
                }}
                style={{ flex: 1, fontSize: 14, color: inputFg, paddingVertical: 8 }}
              />
              {query ? (
                <Pressable onPress={() => { setQuery(''); if (onSearchChange) onSearchChange(''); }}>
                  <EdgeIcon name="close" size={16} color={drawerIconFg} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            {filteredItems.map((item, idx) => {
              if (!item) return null;
              if (item.divider) {
                return <View key={'div-' + idx} style={[s.dividerH, { backgroundColor: t.border }]} />;
              }
              if (item.section) {
                return (
                  <Text key={'sec-' + idx} style={{ fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: drawerIconFg, paddingHorizontal: 10, paddingTop: 12, paddingBottom: 4 }}>
                    {item.section}
                  </Text>
                );
              }
              const target = resolveItemTarget(item);
              const id = item.id || target || item.label || String(idx);
              const isActive = id === active || (target && target === active);
              const hasBadge = item.badge !== undefined && item.badge !== null && item.badge !== '' && item.badge !== false && item.badge !== 0;
              return (
                <Pressable
                  key={id}
                  disabled={Boolean(item.disabled)}
                  onPress={() => {
                    if (typeof item.onTap === 'function') item.onTap(item);
                    else if (onSelect) onSelect(target || id, item);
                    else if (target && globalThis.$router) globalThis.$router.go(target);
                    if (onClose) onClose();
                  }}
                  style={[s.drawerItem, itemRadius != null && { borderRadius: Number(itemRadius) }, isActive && { backgroundColor: drawerActiveBg }, item.disabled && { opacity: 0.45 }, themeStyles && themeStyles['edge-side-item'], pickThemeClass(itemClass), pickThemeClass(item.class || item.className), itemStyle, item.style]}
                >
                  {item.icon ? <EdgeIcon name={item.icon} filled={isActive} size={Number(item.iconSize) || 19} color={item.danger ? t.danger : (isActive ? drawerActiveFg : drawerIconFg)} /> : null}
                  <Text style={[s.drawerLabel, { flex: 1, color: item.danger ? t.danger : (isActive ? drawerActiveFg : drawerFg) }, themeStyles && themeStyles['edge-side-label'], pickThemeClass(labelClass), labelStyle]}>{item.label || id}</Text>
                  {hasBadge ? (
                    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: drawerActiveFg }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>{String(item.badge)}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
            {children}
          </ScrollView>
          {footer ? <Text style={{ fontSize: 12, color: drawerIconFg, marginTop: 12 }}>{footer}</Text> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function isHiddenFlag(val) {
  return val === false || val === 'false' || val === 'hide' || val === 'none';
}

// The start of the top bar holds the back arrow or the menu button. The page's own back setting decides first;
// a page that asks for the menu (edge.setTop({ menu: true })) gets it in place of the automatic back arrow, as on the web.
export function topBarShowsBack({ pageTop = {}, tab = null, layoutBack = 'auto', isHome = false }) {
  if (pageTop.back !== undefined) return !isHiddenFlag(pageTop.back) && Boolean(pageTop.back);
  if (pageTop.menu !== undefined && !isHiddenFlag(pageTop.menu) && Boolean(pageTop.menu)) return false;
  if (tab && tab.back !== undefined) return !isHiddenFlag(tab.back) && Boolean(tab.back);
  if (layoutBack === 'auto') return !isHome;
  return !isHiddenFlag(layoutBack) && Boolean(layoutBack);
}

export function EdgeTabs({
  tabs = [], sideItems, sideMenu, active, variant = 'capsule',
  top = true, side = true, bottom = true, scroll = true,
  menu = true, search = true, showSearch = true, topBack = 'auto', actions,
  homeTitle = '', title = '', user = '', userSubtitle = '', avatar = '',
  bg, topBg, topFg, topStyle,
  barBg, bottomBg, bottomFg, bottomWidth, activeColor, activeIconColor, activeLabelColor, indicatorColor, notchColor, bubbleBg,
  floating = false, indicator = 'pill', labels = 'always', iconStyle = 'auto', animation = 'spring', scrollable = false, layout = 'vertical',
  shadow, bottomStyle, bottomProps,
  sideBg = '#1E1B2E', sideFg = '#F4F4F8', sideIconColor = '#A1A1AA',
  sideActiveBg = 'rgba(124, 108, 242, 0.22)', sideActiveColor = '#A79AF8',
  sideWidth, sideRadius = 28, sidePosition = 'left', sideSearch = false, sideSearchPlaceholder = 'Search...', sideStyle, sideProps,
  bubbleSize = 48, iconSize = 21, back = false,
  header, footer = '', rightIcon, onRightTap, onSearch, onSelect, style, children,
}) {
  const t = getTheme();
  const [routePath, setRoutePath] = useState(
    () => (active ? (globalThis.$router ? globalThis.$router.resolve(active) : active) : ((globalThis.$route && globalThis.$route.path) || '/'))
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [dynTop, setDynTop] = useState(() => (__scaffold && __scaffold.top) || {});

  useEffect(() => {
    if (active) setRoutePath(globalThis.$router ? globalThis.$router.resolve(active) : active);
  }, [active]);

  useEffect(() => {
    if (!globalThis.$router || typeof globalThis.$router.subscribe !== 'function') return undefined;
    return globalThis.$router.subscribe(setRoutePath);
  }, []);

  useEffect(() => {
    if (!__scaffold || typeof __scaffold.subscribe !== 'function') return undefined;
    return __scaffold.subscribe((snap) => setDynTop((snap && snap.top) || {}));
  }, []);

  const tabList = Array.isArray(tabs) ? tabs : [];
  const currentPath = active ? (globalThis.$router ? globalThis.$router.resolve(active) : active) : routePath;
  const activeTab = tabList.find((it) => it && resolveItemTarget(it) === currentPath) || null;
  const derivedTitle = dynTop.title || title || (activeTab && (activeTab.title || activeTab.label)) || '';
  const isHome = currentPath === '/';
  const homeLines = homeTitle ? String(homeTitle).split(/\\\\n|\\n|\\s*\\|\\s*/) : [];
  const isOverlayBottom = Boolean(floating || variant === 'capsule' || variant === 'pill' || variant === 'dark' || variant === 'floating' || variant === 'glass' || variant === 'expand' || variant === 'shift');

  const showMenuBtn = !isHiddenFlag(side) && (
    dynTop.menu !== undefined ? !isHiddenFlag(dynTop.menu) && Boolean(dynTop.menu)
    : (activeTab && activeTab.menu !== undefined) ? !isHiddenFlag(activeTab.menu) && Boolean(activeTab.menu)
    : !isHiddenFlag(menu) && Boolean(menu)
  );
  const hideSearchBtn = isHiddenFlag(search) || isHiddenFlag(showSearch)
    || (activeTab && (isHiddenFlag(activeTab.search) || isHiddenFlag(activeTab.showSearch)))
    || isHiddenFlag(dynTop.search) || isHiddenFlag(dynTop.showSearch);
  const forceShowSearch = search === 'show' || showSearch === 'show';
  const showBackBtn = topBarShowsBack({ pageTop: dynTop, tab: activeTab, layoutBack: topBack, isHome });

  const resolvedActions = dynTop.actions !== undefined ? dynTop.actions
    : (activeTab && activeTab.actions !== undefined) ? activeTab.actions
    : actions;

  const handleSelect = (nextTarget, item) => {
    setMenuOpen(false);
    if (onSelect) onSelect(nextTarget, item);
    else if (nextTarget && globalThis.$router) globalThis.$router.go(nextTarget);
  };

  const renderRightButtons = (fallbackIcon, fallbackTap, includeSearch = false) => {
    if (resolvedActions === false) return <View style={{ width: 44 }} />;
    if (Array.isArray(resolvedActions) && resolvedActions.length > 0) {
      const list = includeSearch && !hideSearchBtn && !resolvedActions.some((a) => a && a.icon === 'search')
        ? [{ id: '__search', icon: 'search', onTap: fallbackTap }, ...resolvedActions]
        : resolvedActions;
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {list.map((act, idx) => (
            <Pressable
              key={act.id || act.icon || String(idx)}
              onPress={() => {
                if (typeof act.onTap === 'function') act.onTap();
                else if (act.openMenu && side !== false) setMenuOpen(true);
                else if (act.to && globalThis.$router) globalThis.$router.go(act.to);
              }}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: act.bg || t.card, alignItems: 'center', justifyContent: 'center' }}
            >
              <EdgeIcon name={act.icon || 'ellipsis'} size={act.iconSize || 20} color={act.color || t.fg} />
            </Pressable>
          ))}
        </View>
      );
    }
    return (
      <Pressable
        onPress={fallbackTap}
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' }}
      >
        <EdgeIcon name={fallbackIcon} size={20} color={t.fg} />
      </Pressable>
    );
  };

  const drawerHeader = header || (user ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <EdgeAvatar src={avatar} name={user} size={44} />
      <View style={{ gap: 2 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: sideFg }}>{user}</Text>
        {userSubtitle ? <Text style={{ fontSize: 12, color: '#94A3B8' }}>{userSubtitle}</Text> : null}
      </View>
    </View>
  ) : null);

  const showTopBar = dynTop.show === false ? false : (activeTab && activeTab.top === false ? false : top !== false);
  const resolvedTopBg = dynTop.bg || topBg;
  const resolvedTopFg = dynTop.color || topFg || t.fg;

  return (
    <View style={[s.shell, { position: 'relative', backgroundColor: bg || t.bg }, style]}>
      {!showTopBar ? null : React.isValidElement(top) ? top : (isHome && homeLines.length > 0 ? (
        <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }, resolvedTopBg && { backgroundColor: resolvedTopBg }, topStyle]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {showMenuBtn ? (
              <Pressable onPress={() => setMenuOpen(true)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' }}>
                <EdgeIcon name="menu" size={21} color={resolvedTopFg} />
              </Pressable>
            ) : null}
            <View>
              {homeLines.map((ln, idx) => (
                <Text key={idx} style={{ fontSize: 24, fontWeight: '700', color: resolvedTopFg, lineHeight: 29 }}>{ln}</Text>
              ))}
            </View>
          </View>
          {hideSearchBtn && !Array.isArray(resolvedActions) ? <View style={{ width: 44 }} /> : renderRightButtons(rightIcon || 'search', () => {
            if (onSearch) onSearch();
            else if (onRightTap) onRightTap();
            else if (globalThis.toast) globalThis.toast('Search');
          }, forceShowSearch)}
        </View>
      ) : (
        <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }, resolvedTopBg && { backgroundColor: resolvedTopBg }, topStyle]}>
          {showBackBtn ? (
            <Pressable onPress={() => globalThis.$router && globalThis.$router.back()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' }}>
              <EdgeIcon name="arrow-back" size={20} color={resolvedTopFg} />
            </Pressable>
          ) : showMenuBtn ? (
            <Pressable onPress={() => setMenuOpen(true)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' }}>
              <EdgeIcon name="menu" size={21} color={resolvedTopFg} />
            </Pressable>
          ) : <View style={{ width: 44 }} />}
          <Text style={{ fontSize: 17, fontWeight: '700', color: resolvedTopFg }} numberOfLines={1}>{derivedTitle}</Text>
          {renderRightButtons(rightIcon || (currentPath === '/profile' ? 'settings' : 'bell'), () => {
            if (onRightTap) onRightTap();
            else if (showMenuBtn) setMenuOpen(true);
          })}
        </View>
      ))}

      {!isHiddenFlag(side) ? (
        <EdgeSideNav
          {...(sideProps || null)}
          open={menuOpen}
          items={sideMenu || sideItems || tabs}
          active={currentPath}
          side={sidePosition}
          width={sideWidth}
          bg={sideBg}
          fg={sideFg}
          iconColor={sideIconColor}
          activeBg={sideActiveBg}
          activeColor={sideActiveColor}
          radius={sideRadius}
          searchable={sideSearch}
          searchPlaceholder={sideSearchPlaceholder}
          style={sideStyle}
          header={drawerHeader}
          footer={footer}
          onSelect={handleSelect}
          onClose={() => setMenuOpen(false)}
        />
      ) : null}

      {scroll !== false ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingBottom: isOverlayBottom ? 100 : 16 }} pinchGestureEnabled={false} maximumZoomScale={1} minimumZoomScale={1} bouncesZoom={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingBottom: isOverlayBottom ? 100 : 0 }}>{children}</View>
      )}

      {!isHiddenFlag(bottom) ? (React.isValidElement(bottom) ? bottom : (
        <View style={isOverlayBottom ? { position: 'absolute', left: 0, right: 0, bottom: 10, alignItems: 'center' } : null}>
          <EdgeBottomNav
            {...(bottomProps || null)}
            variant={variant}
            floating={floating}
            overlay={false}
            indicator={indicator}
            labels={labels}
            iconStyle={iconStyle}
            animation={animation}
            scrollable={scrollable}
            layout={layout}
            shadow={shadow}
            bg={bottomBg || barBg}
            fg={bottomFg}
            width={bottomWidth}
            activeColor={activeColor}
            activeIconColor={activeIconColor}
            activeLabelColor={activeLabelColor}
            indicatorColor={indicatorColor}
            notchColor={notchColor}
            bubbleBg={bubbleBg}
            bubbleSize={bubbleSize}
            iconSize={iconSize}
            back={back}
            border={false}
            style={bottomStyle}
            active={currentPath}
            items={tabs}
            onSelect={handleSelect}
          />
        </View>
      )) : null}
    </View>
  );
}

export function EdgeTabRow({ tabs = [], items = [], active = '', value = '', onChange, onSelect, style }) {
  const t = getTheme();
  const list = Array.isArray(tabs) && tabs.length ? tabs : (Array.isArray(items) ? items : []);
  const current = active || value;
  const pick = onChange || onSelect;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={s.tabRow}>
      {list.map((tab, idx) => {
        const id = typeof tab === 'string' ? tab : (tab.id || tab.value || tab.label || String(idx));
        const label = typeof tab === 'string' ? tab : (tab.label || id);
        const isActive = id === current;
        return (
          <Pressable
            key={id}
            onPress={() => pick && pick(id, tab)}
            style={({ pressed }) => [
              s.tabRowItem,
              { backgroundColor: t.card, borderColor: t.border },
              isActive && { backgroundColor: t.accent, borderColor: t.accent },
              pressed && s.pressedScale,
            ]}
          >
            <Text style={[s.tabRowText, { color: t.fg }, isActive && { color: '#FFFFFF' }]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function EdgePager({ style, children }) {
  return (
    <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={style}>
      {children}
    </ScrollView>
  );
}

export function EdgeBottomSheet({ open = false, title = '', subtitle = '', onClose, style, children }) {
  const t = getTheme();
  return (
    <Modal visible={Boolean(open)} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.sheetBackdrop} onPress={onClose}>
        <Pressable style={[s.sheetBody, { backgroundColor: t.card }, style]} onPress={() => {}}>
          <View style={[s.sheetHandle, { backgroundColor: t.border }]} />
          {title ? (
            <View style={s.modalHeadRow}>
              <View style={{ flex: 1 }}>
                <Text style={[s.sheetTitle, { color: t.fg, marginBottom: subtitle ? 2 : 0 }]}>{title}</Text>
                {subtitle ? <Text style={[s.cardSub, { color: t.muted, marginBottom: 0 }]}>{subtitle}</Text> : null}
              </View>
              {onClose ? (
                <Pressable onPress={onClose} style={[s.iconCircle, { backgroundColor: t.surface }]}>
                  <EdgeIcon name="close" size={18} color={t.fg} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
export const EdgeSheet = EdgeBottomSheet;

export function EdgeModal({ open = false, title = '', subtitle = '', onClose, style, children }) {
  const t = getTheme();
  return (
    <Modal visible={Boolean(open)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.modalBackdrop} onPress={onClose}>
        <Pressable style={[s.modalBody, { backgroundColor: t.card }, style]} onPress={() => {}}>
          {title ? (
            <View style={s.modalHeadRow}>
              <View style={{ flex: 1 }}>
                <Text style={[s.sheetTitle, { color: t.fg, marginBottom: subtitle ? 2 : 0 }]}>{title}</Text>
                {subtitle ? <Text style={[s.cardSub, { color: t.muted, marginBottom: 0 }]}>{subtitle}</Text> : null}
              </View>
              {onClose ? (
                <Pressable onPress={onClose} style={[s.iconCircle, { backgroundColor: t.surface }]}>
                  <EdgeIcon name="close" size={18} color={t.fg} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function EdgeAlertDialog({
  open = false, title = '', message = '', confirmLabel = 'OK', cancelLabel = '',
  danger = false, onConfirm, onCancel, onClose, style,
}) {
  const t = getTheme();
  const dismiss = onCancel || onClose;
  return (
    <Modal visible={Boolean(open)} transparent animationType="fade" onRequestClose={dismiss}>
      <Pressable style={s.modalBackdrop} onPress={dismiss}>
        <Pressable style={[s.modalBody, { backgroundColor: t.card }, style]} onPress={() => {}}>
          {title ? <Text style={[s.sheetTitle, { color: t.fg, marginBottom: 6 }]}>{title}</Text> : null}
          {message ? <Text style={[s.bodyText, { color: t.muted, marginBottom: 18 }]}>{message}</Text> : null}
          <View style={s.dialogActions}>
            {cancelLabel ? (
              <Pressable onPress={dismiss} style={[s.dialogBtn, { backgroundColor: t.surface }]}>
                <Text style={[s.btnText, { color: t.fg }]}>{cancelLabel}</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => { onConfirm && onConfirm(); }}
              style={[s.dialogBtn, { backgroundColor: danger ? t.danger : t.accent }]}
            >
              <Text style={[s.btnText, { color: '#FFFFFF' }]}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function EdgeFullscreenModal({ open = false, title = '', subtitle = '', onClose, style, children }) {
  const t = getTheme();
  return (
    <Modal visible={Boolean(open)} animationType="slide" onRequestClose={onClose}>
      <View style={[s.shell, { backgroundColor: t.bg, paddingTop: 44 }, style]}>
        <EdgeTopBar
          safeArea={false}
          title={title}
          subtitle={subtitle}
          right={onClose ? (
            <Pressable onPress={onClose} style={[s.iconCircle, { backgroundColor: t.surface }]}>
              <EdgeIcon name="close" size={18} color={t.fg} />
            </Pressable>
          ) : null}
        />
        <ScrollView contentContainerStyle={{ padding: 16, flexGrow: 1 }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

export function EdgeActionSheet({ open = false, title = '', message = '', actions = [], cancelLabel = 'Cancel', onClose, style }) {
  const t = getTheme();
  const list = Array.isArray(actions) ? actions : [];
  return (
    <Modal visible={Boolean(open)} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.sheetBackdrop} onPress={onClose}>
        <Pressable style={[s.sheetBody, { backgroundColor: t.card }, style]} onPress={() => {}}>
          <View style={[s.sheetHandle, { backgroundColor: t.border }]} />
          {title ? <Text style={[s.sheetTitle, { color: t.fg, marginBottom: message ? 4 : 12 }]}>{title}</Text> : null}
          {message ? <Text style={[s.cardSub, { color: t.muted, marginBottom: 12 }]}>{message}</Text> : null}
          {list.map((act, idx) => (
            <Pressable
              key={act.id || act.label || String(idx)}
              onPress={() => { onClose && onClose(); act.onTap && act.onTap(); act.onPress && act.onPress(); }}
              style={[s.menuItemRow, { borderBottomColor: t.border }]}
            >
              {act.icon ? <EdgeIcon name={act.icon} size={19} color={act.danger ? t.danger : t.fg} /> : null}
              <Text style={[s.menuText, { color: act.danger ? t.danger : t.fg }]}>{act.label}</Text>
            </Pressable>
          ))}
          {cancelLabel ? (
            <Pressable onPress={onClose} style={[s.cancelSheetBtn, { backgroundColor: t.surface }]}>
              <Text style={[s.btnText, { color: t.fg }]}>{cancelLabel}</Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function EdgeLoadingModal({ open = false, message = 'Loading...', style }) {
  const t = getTheme();
  return (
    <Modal visible={Boolean(open)} transparent animationType="fade">
      <View style={s.modalBackdrop}>
        <View style={[s.loadingBox, { backgroundColor: t.card }, style]}>
          <ActivityIndicator size="large" color={t.accent} />
          {message ? <Text style={[s.bodyText, { color: t.fg, marginTop: 12, fontWeight: '600' }]}>{message}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

export function EdgeMenu({ open = false, items = [], onSelect, onClose, style, children }) {
  const t = getTheme();
  const list = Array.isArray(items) ? items : [];
  return (
    <EdgeModal open={open} onClose={onClose} style={style}>
      {list.map((item, idx) => {
        const label = typeof item === 'string' ? item : (item.label || String(idx));
        const icon = typeof item === 'object' ? item.icon : null;
        const danger = typeof item === 'object' && item.danger;
        return (
          <Pressable
            key={idx}
            onPress={() => { onSelect && onSelect(item, idx); onClose && onClose(); }}
            style={[s.menuItemRow, { borderBottomColor: t.border }]}
          >
            {icon ? <EdgeIcon name={icon} size={18} color={danger ? t.danger : t.fg} /> : null}
            <Text style={[s.menuText, { color: danger ? t.danger : t.fg }]}>{label}</Text>
          </Pressable>
        );
      })}
      {children}
    </EdgeModal>
  );
}

export function EdgeModalHost() {
  const [state, setState] = useState(__modals.current);
  const [inputVal, setInputVal] = useState('');
  React.useEffect(() => __modals.subscribe((next) => {
    setState(next);
    if (next.prompt) setInputVal(String(next.prompt.defaultValue || ''));
  }), []);
  const t = getTheme();

  return (
    <>
      <EdgeAlertDialog
        open={Boolean(state.alert)}
        title={state.alert && state.alert.title}
        message={state.alert && state.alert.message}
        confirmLabel={(state.alert && state.alert.confirmLabel) || 'OK'}
        cancelLabel={state.alert && state.alert.cancelLabel}
        danger={Boolean(state.alert && state.alert.danger)}
        onConfirm={() => __modals.resolveAlert(true)}
        onCancel={() => __modals.resolveAlert(false)}
      />
      <EdgeModal
        open={Boolean(state.prompt)}
        title={(state.prompt && state.prompt.title) || 'Input'}
        subtitle={state.prompt && state.prompt.message}
        onClose={() => __modals.resolvePrompt(null)}
      >
        <EdgeTextInput
          value={inputVal}
          placeholder={(state.prompt && state.prompt.placeholder) || ''}
          onChangeText={setInputVal}
        />
        <View style={s.dialogActions}>
          <Pressable onPress={() => __modals.resolvePrompt(null)} style={[s.dialogBtn, { backgroundColor: t.surface }]}>
            <Text style={[s.btnText, { color: t.fg }]}>Cancel</Text>
          </Pressable>
          <Pressable onPress={() => __modals.resolvePrompt(inputVal)} style={[s.dialogBtn, { backgroundColor: t.accent }]}>
            <Text style={[s.btnText, { color: '#FFFFFF' }]}>OK</Text>
          </Pressable>
        </View>
      </EdgeModal>
      <EdgeActionSheet
        open={Boolean(state.sheet)}
        title={state.sheet && state.sheet.title}
        message={state.sheet && state.sheet.message}
        actions={(state.sheet && state.sheet.actions) || []}
        onClose={() => __modals.closeSheet()}
      />
      <EdgeLoadingModal
        open={Boolean(state.loading && state.loading.open)}
        message={state.loading && state.loading.message}
      />
      <EdgeToast
        {...(state.toast && typeof state.toast === 'object' ? state.toast : null)}
        visible={Boolean(state.toast)}
        message={typeof state.toast === 'string' ? state.toast : ((state.toast && state.toast.message) || '')}
        position={(state.toast && state.toast.position) || 'center'}
        className={state.toast && (state.toast.class || state.toast.className)}
      />
    </>
  );
}

/* ---------- k-animate: enter animations with the Kreft preset names ----------
 * Expo has no CSS, so k-animate="slide-up" becomes <EdgeAnimate preset="slide-up">, which plays
 * the same presets with Animated: opacity + transform only, so the native driver can run them.
 * It animates when the element appears (mount); a leave animation needs the element to stay
 * mounted, so removal is immediate, like a web element without k-animate.after.
 * ---------------------------------------------------------------------------------------------- */
const KREFT_ANIM = {
  fade: { opacity: [0, 1], duration: 250 },
  slide: { opacity: [0, 1], translateY: [14, 0], duration: 250 },
  'slide-up': { opacity: [0, 1], translateY: [18, 0], duration: 250 },
  'slide-down': { opacity: [0, 1], translateY: [-18, 0], duration: 250 },
  'slide-left': { opacity: [0, 1], translateX: [24, 0], duration: 260 },
  'slide-right': { opacity: [0, 1], translateX: [-24, 0], duration: 260 },
  scale: { opacity: [0, 1], scale: [0.9, 1], duration: 200 },
  zoom: { opacity: [0, 1], scale: [0.82, 1], duration: 240 },
  pop: { opacity: [0, 1], scale: [0.6, 1], duration: 350, spring: true },
  spring: { opacity: [0, 1], translateY: [18, 0], scale: [0.92, 1], duration: 420, spring: true },
  flip: { opacity: [0, 1], rotateX: [-18, 0], scale: [0.96, 1], duration: 280 },
  blur: { opacity: [0, 1], scale: [0.98, 1], duration: 260 },
  sheet: { opacity: [0, 1], translateY: [60, 0], duration: 280 },
  pulse: { scale: [1, 1.06, 1], duration: 400 },
  shake: { translateX: [0, -6, 6, -4, 4, 0], duration: 360 },
};

// One Animated.Value drives the whole preset: 0 is the first frame, 1 the settled element.
function krefAnimRange(value, range) {
  return value.interpolate({
    inputRange: range.map((_, i) => i / (range.length - 1)),
    outputRange: range,
  });
}

function krefAnimStyle(value, name) {
  const spec = KREFT_ANIM[name] || KREFT_ANIM.fade;
  const style = {};
  if (spec.opacity) style.opacity = krefAnimRange(value, spec.opacity);
  const transform = [];
  if (spec.translateX) transform.push({ translateX: krefAnimRange(value, spec.translateX) });
  if (spec.translateY) transform.push({ translateY: krefAnimRange(value, spec.translateY) });
  if (spec.scale) transform.push({ scale: krefAnimRange(value, spec.scale) });
  if (spec.rotateX) transform.push({ perspective: 640 }, { rotateX: krefAnimRange(value, spec.rotateX) });
  if (transform.length) style.transform = transform;
  return style;
}

export function EdgeAnimate({ preset = 'fade', delay = 0, duration, style, children }) {
  const progress = useRef(null);
  if (progress.current === null) progress.current = new Animated.Value(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    if (AccessibilityInfo && AccessibilityInfo.isReduceMotionEnabled) {
      AccessibilityInfo.isReduceMotionEnabled().then(
        (on) => { if (alive) setReduceMotion(Boolean(on)); },
        () => {}
      );
    }
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const value = progress.current;
    value.setValue(0);
    if (reduceMotion) {
      value.setValue(1);
      return undefined;
    }
    const spec = KREFT_ANIM[preset] || KREFT_ANIM.fade;
    const config = { toValue: 1, delay: Number(delay) || 0, useNativeDriver: true };
    if (spec.spring) {
      Animated.spring(value, Object.assign({}, config, { speed: 18, bounciness: 9 })).start();
    } else {
      Animated.timing(value, Object.assign({}, config, {
        duration: Number(duration) || spec.duration || 250,
        easing: Easing.out(Easing.cubic),
      })).start();
    }
    return () => { if (typeof value.stopAnimation === 'function') value.stopAnimation(); };
  }, [preset, delay, duration, reduceMotion]);

  return <Animated.View style={[style, krefAnimStyle(progress.current, preset)]}>{children}</Animated.View>;
}
`;
}

module.exports = { layoutAndNavSource };
