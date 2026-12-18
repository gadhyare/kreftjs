# KreftJS Mobile — Edge Elements Guide

A plain, hands-on guide to all **44 Edge UI components** (`<edge-*>`) built for **KreftJS Mobile** (Android, iOS, Foldables, Apple Duo, and Tablets). Every element is written in `.kreft`, styled for thumbs, and works with Light/Dark mode, RTL, and automatic tablet/foldable rail out of the box.

![The 44 Edge elements grouped by job: shell, layout, actions, inputs, lists, overlays, text and gestures](images/diagrams/edge-elements.png)

### Table of Contents

- [1. Getting Started (CSS, Imports & Styling)](#1-getting-started-css-imports--styling)
- [2. Shell & Navigation (5)](#2-shell--navigation-5)
- [3. Layout Primitives (7)](#3-layout-primitives-7)
- [4. Buttons & Actions (5)](#4-buttons--actions-5)
- [5. Forms & Inputs (6)](#5-forms--inputs-6)
- [6. Lists, Grids & Paging (7)](#6-lists-grids--paging-7)
- [7. Overlays & Menus (3)](#7-overlays--menus-3)
- [8. Text, Media & Feedback (7)](#8-text-media--feedback-7)
- [9. Gestures, Map, Canvas & WebView (4)](#9-gestures-map-canvas--webview-4)

---

## 1. Getting Started (CSS, Imports & Styling)

### Start a mobile project (or add Edge to an existing one)
```bash
# Start fresh — ships with all 44 Edge elements and edge.css ready to go
npx kreft new my-app --mobile

# Already have a mobile project? Copy the Edge kit into it
npx kreft mobile:ui
```

### Load `ui.css`, `edge.css`, and `theme.css` in `frontend/index.html`
Every new mobile app (`kreft new my-app --mobile` or `kreft mobile:ui`) creates and links all three stylesheets in cascade order automatically:
```html
<head>
  <link rel="stylesheet" href="ui.css">
  <link rel="stylesheet" href="edge.css">
  <link rel="stylesheet" href="theme.css">
</head>
```
> Don't edit `edge.css` directly — updates can overwrite it. Edit `frontend/theme.css` instead (or regenerate it with `npx kreft publish theme`) to customize `--background`, `--edge-bg`, `--edge-fg`, `--edge-card`, `--edge-accent`, `--edge-top-bg`, `--edge-top-fg`, `--edge-bottom-bg`, `--edge-bottom-fg`, `--edge-bottom-active`, and `--edge-radius` for both Light and Dark modes.

### Register the elements in `frontend/index.html`
```html
<script>
  Kreftjs.app()
    // Best option: load any <edge-*> tag automatically on demand
    .components('edge-', 'components/edge/')

    // Or pick just one element by hand:
    // .component('edge-button', 'components/edge/EdgeButton.kreft')
    .mount('#app')
</script>
```
> Any `<edge-*>` element you never use is stripped out automatically when you run `kreft mobile:build`, so your APK stays tiny.

### Control the Top Bar, Bottom Bar, Background & Theme from any page
Every mobile page can update the app shell bars, background, glass material, sidebar menu, or whole theme in one call using `use edge` and `edge.setup({ … })`:
```html
use edge

on ready {
  edge.setup({
    bg: '#f4f7f5',
    top: {
      title: 'Orders',
      subtitle: '12 pending',
      menu: true,
      bg: '#131c16',
      color: '#fffaf0',
    },
    bottom: {
      variant: 'floating',
      labels: 'always',
      activeColor: '#f5b935',
    },
  })
}
```
Need a quick one-line update? Use `edge.title('Orders', '12 pending')`, `edge.setGlass(true)`, `toast('Saved!', 'success')`, or `buzz('light')`. Need to switch the whole app's colors dynamically at runtime? Call `edge.setTheme({ bg: '#f4f1ea', accent: '#2563eb', topBg: '#0f172a', topFg: '#ffffff', bottomBg: '#0f172a', bottomActive: '#60a5fa' })` (and `edge.clearTheme()` to reset). Need a full-screen view for onboarding or a camera? Call `edge.hideBars()`, and bring them back with `edge.showBars()`.

### Adding custom CSS to an Edge element
- **One quick tweak:** override `--edge-*` tokens on a wrapper (`<div style="--edge-accent: #10b981;">...</div>`), or use built-in props like `bg` and `color` on `<edge-button>`.
- **Custom CSS rules:** wrap the element in a class and target its inner control in an unscoped `<style>` or `theme.css` (e.g. `.my-cta button[data-edge] { ... }` or `.my-input .fld { ... }`).
- **Full control:** run `npx kreft publish edge EdgeButton` (or `EdgeTextInput`) and edit `<style scoped>` directly.
- **Need a component Edge doesn't ship?** Drop `frontend/components/edge/EdgeRating.kreft` in that folder and use `<edge-rating>` right away — you can style it with `--edge-*` tokens (works 100% offline) or wrap DaisyUI 5 classes (`npx kreft add daisyui`).

---

## 2. Shell & Navigation (5)

![The Shell & Navigation elements, live.](images/edge-guide-2.png)

### `<edge-shell>`
The frame of a mobile screen. It locks your top bar and bottom bar in place so only the middle content scrolls.
- **Props:** `scroll=true`, `bg=''` | **Slots:** `top`, default, `bottom`
```html
<edge-shell>
  <template k-slot:top><edge-top-bar title="Home"></edge-top-bar></template>
  <div class="p-4">Main content</div>
  <template k-slot:bottom><edge-bottom-nav items={nav}></edge-bottom-nav></template>
</edge-shell>
```

### `<edge-top-bar>`
The header bar at the top of your screen — handles titles, subtitles, back buttons, frosted blur, and right-side actions.
- **Props:** `title=''`, `subtitle=''`, `back=false`, `autoBack=true`, `bg=''`, `color=''`, `border=true`, `center=false`, `elevated=false`, `blur=false`, `large=false`, `loading=false`, `left=[]`, `right=[]`
- **Events:** `@back`, `@action`
```html
<edge-top-bar title="Profile" subtitle="Account" back blur @back={goBack}></edge-top-bar>
```

### `<edge-bottom-nav>`
The tab bar at the bottom of the phone. Supports floating pills, notification badges, haptics, and automatic active-route highlighting.
- **Props:** `items=[]`, `active=''`, `variant=''` (`minimal|glass|floating|center-action|pill|dark|gradient|line`), `labels='always'` (`always|active|never`), `indicator='pill'` (`pill|line|none`), `floating=false`, `blur=false`, `haptics=true`, `bg=''`, `color=''`, `activeColor=''`, `indicatorColor=''`
- **Events:** `@select`
```html
<edge-bottom-nav floating blur items={[
  { label: 'Home', icon: 'home', to: '/' },
  { label: 'Chat', icon: 'mail', to: '/chat', badge: 3 }
]} @select={onTab}></edge-bottom-nav>
```

### `<edge-side-nav>`
A slide-out drawer menu. Users can swipe it closed from the edge, tap outside, or press Escape — and it flips sides automatically in RTL.
- **Props:** `k-model`, `side='start'`, `width=308`, `title=''`, `subtitle=''`, `avatar=''`, `items=[]`, `active=''`, `swipe=true`, `dismissible=true`
- **Events:** `@update:modelValue`, `@select`, `@close`
```html
<edge-side-nav k-model="drawerOpen" title="My App" items={menuItems} @select={openItem}></edge-side-nav>
```

### `<edge-tab-row>`
A horizontal row of tabs that scrolls smoothly sideways when you have more tabs than fit on one screen.
- **Props:** `k-model`, `tabs=[]`, `fill=false`, `variant='line'`, `color=''`, `border=true`
- **Events:** `@update:modelValue`
```html
<edge-tab-row k-model="tab" tabs={[
  { label: 'All', value: 'all' },
  { label: 'Unread', value: 'unread', badge: 4 }
]}></edge-tab-row>
```

---

## 3. Layout Primitives (7)

![Layout primitives: row, spacer, divider, stack and a horizontal scroll view.](images/edge-guide-3.png)

### `<edge-card>`
Ready-made mobile card (standard item row with `trailing` slot, titled panel, or rich `hero` banner) with zero boilerplate CSS.
- **Props:** `title=''`, `subtitle=''`, `kicker=''`, `badge=''`, `badgeTone='success'`, `icon=''`, `logo=''`, `bg=''`, `color=''`, `hero=false`, `pad=16`, `radius=0`, `bordered=true`, `clickable=false` | **Events:** `@click` | **Slots:** default, `trailing`, `footer`
```html
<edge-card hero kicker="FRESH MARKET" title="Khudrad" subtitle="Daily produce" logo="logo-mark.svg" bg="#183B2F" color="#fff"></edge-card>
```

### `<edge-column>`
Stacks children vertically with consistent spacing and padding — handy when you don't want to write flex CSS by hand.
- **Props:** `gap=8`, `align='stretch'`, `justify='start'`, `pad=0`, `grow=false`
```html
<edge-column gap={12} pad={16}>
  <edge-text weight={700}>Hello</edge-text>
  <edge-button label="Continue" full></edge-button>
</edge-column>
```

### `<edge-row>`
Places children side by side with clean alignment and optional wrapping.
- **Props:** `gap=8`, `align='center'`, `justify='start'`, `wrap=false`, `pad=0`, `grow=false`
```html
<edge-row gap={12} justify="between">
  <edge-text>Total</edge-text>
  <edge-text weight={700}>$24.00</edge-text>
</edge-row>
```

### `<edge-stack>`
Layers children on top of one another (the last child sits on top). Great for putting a badge on an avatar or text over a banner image.
- **Props:** `align='center'`, `height=0`
```html
<edge-stack height={180}>
  <edge-image src="banner.jpg" radius={16}></edge-image>
  <edge-text color="#fff" weight={700}>Featured</edge-text>
</edge-stack>
```

### `<edge-spacer>`
Adds breathing room. Leave `size` blank to push neighbors apart inside a row or column, or pass a pixel number (`size={16}`).
- **Props:** `size=0`
```html
<edge-row>
  <edge-text>Left</edge-text>
  <edge-spacer></edge-spacer>
  <edge-text>Right</edge-text>
</edge-row>
```

### `<edge-divider>`
A crisp hair-thin line to separate sections, with an optional centered label (like `"or"` on a login screen).
- **Props:** `vertical=false`, `inset=0`, `color=''`, `label=''`, `space=0`
```html
<edge-divider label="or"></edge-divider>
```

### `<edge-scroll-view>`
A self-contained scrollable area — ideal for horizontal chip strips or snapping card rails.
- **Props:** `horizontal=false`, `snap=false`, `hideBar=false`, `height=0`
- **Events:** `@scroll`
```html
<edge-scroll-view horizontal snap hideBar>
  <edge-chip label="All" selected></edge-chip>
  <edge-chip label="New"></edge-chip>
</edge-scroll-view>
```

---

## 4. Buttons & Actions (5)

![The Buttons & Actions elements, live.](images/edge-guide-4.png)

### `<edge-button>`
A thumb-sized button with seven visual styles, built-in loading spinner, icons, and a light haptic tap on phones.
- **Props:** `label=''`, `icon=''`, `iconEnd=''`, `variant='filled'` (`filled|tonal|soft|outline|text|danger|success`), `size='md'` (`sm|md|lg`), `full=false`, `round=false`, `square=false`, `loading=false`, `disabled=false`, `badge=''`, `type='button'`, `bg=''`, `color=''`, `haptics=true`
- **Events:** `@click`
```html
<edge-button label="Save" icon="check" variant="filled" full @click={save}></edge-button>
```

### `<edge-button-group>`
A segmented toggle bar where the user picks one option (like Day / Week / Month).
- **Props:** `k-model`, `options=[]`, `full=true`, `size='md'`, `disabled=false`, `bg=''`, `activeColor=''`
- **Events:** `@update:modelValue`
```html
<edge-button-group k-model="view" options={[
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' }
]}></edge-button-group>
```

### `<edge-fab>`
The floating action button anchored over your screen. Use it as a single round `+` button, a wider labeled pill (`extended`), or a speed-dial menu (`actions`).
- **Props:** `icon='plus'`, `label=''`, `extended=false`, `position='end'` (`start`, `end`, `center`, `left`, `right`), `bottom=''` (a distance from the bottom: `100` or `"6rem"`), `bg=''`, `color=''`, `size='md'`, `variant='filled'`, `hidden=false`, `loading=false`, `disabled=false`, `actions=[]`
- **On Expo:** `icon`, `label`, `position` and `bottom` (points from the bottom of the screen). From any page it floats over the whole screen, above the bottom bar by itself.
- **Events:** `@click`, `@action`
```html
<edge-fab icon="plus" @click={addItem}></edge-fab>
```

### `<edge-chip>`
Compact pill for filters, tags, or quick choices — can be toggled on/off or dismissed with a close icon.
- **Props:** `label=''`, `icon=''`, `selected=false`, `check=false`, `closable=false`, `disabled=false`, `size='md'`, `tone='neutral'`
- **Events:** `@click`, `@close`
```html
<edge-chip label="Active" selected closable @click={toggle} @close={remove}></edge-chip>
```

### `<edge-pressable>`
Turns any custom card or container into a tactile button with scale/opacity press feedback and long-press support.
- **Props:** `feedback='opacity'` (`opacity|scale|highlight|none`), `radius=0`, `disabled=false`, `haptics=false`
- **Events:** `@press`, `@longpress`, `@pressin`, `@pressout`
```html
<edge-pressable feedback="scale" haptics @press={open} @longpress={showMenu}>
  <div class="card">Tap or hold me</div>
</edge-pressable>
```

---

## 5. Forms & Inputs (6)

![The Forms & Inputs elements, live.](images/edge-guide-5.png)

### `<edge-text-input>`
A mobile-friendly input that prevents iOS auto-zoom, with built-in labels, hints, error states, password toggle, clear button, and multiline mode.
- **Props:** `k-model`, `label=''`, `placeholder=''`, `type='text'`, `icon=''`, `hint=''`, `error=''`, `clearable=false`, `multiline=false`, `rows=3`, `maxlength=0`, `disabled=false`, `readonly=false`, `required=false`, `loading=false`, `counter=false`, `prefix=''`, `suffix=''`, `variant='outline'`, `size='md'`, `border=true`, `shadow=true` (`false` or `"none"` drop the outline or the shadow)
- **Events:** `@update:modelValue`, `@enter`, `@focus`, `@blur`
```html
<edge-text-input k-model="email" label="Email" type="email" clearable @enter={submit}></edge-text-input>
```

### `<edge-select>`
A clean dropdown that opens the phone's native picker wheel or sheet.
- **Props:** `k-model`, `options=[]`, `label=''`, `placeholder=''`, `hint=''`, `error=''`, `icon=''`, `variant='outline'`, `disabled=false`, `required=false`
- **Events:** `@update:modelValue`
```html
<edge-select k-model="country" label="Country" options={['Somalia', 'Kenya', 'UAE']} placeholder="Choose…"></edge-select>
```

### `<edge-toggle>`
An on/off switch for settings screens, with room for a label and a short description underneath.
- **Props:** `k-model`, `label=''`, `subtitle=''`, `icon=''`, `color=''`, `disabled=false`, `loading=false`
- **Events:** `@update:modelValue`
```html
<edge-toggle k-model="notify" label="Push Notifications" subtitle="Order updates"></edge-toggle>
```

### `<edge-checkbox>`
A touch-friendly checkbox for agreements, checklists, or multi-select forms.
- **Props:** `k-model`, `label=''`, `subtitle=''`, `color=''`, `disabled=false`, `indeterminate=false`
- **Events:** `@update:modelValue`
```html
<edge-checkbox k-model="agree" label="I agree to the terms"></edge-checkbox>
```

### `<edge-radio-group>`
Pick one option from a short list — render it as classic radio rows or tappable cards (`cards`).
- **Props:** `k-model`, `options=[]`, `horizontal=false`, `cards=false`, `color=''`
- **Events:** `@update:modelValue`
```html
<edge-radio-group k-model="plan" cards options={[
  { label: 'Free', value: 'free', subtitle: '$0/mo' },
  { label: 'Pro', value: 'pro', subtitle: '$9/mo' }
]}></edge-radio-group>
```

### `<edge-slider>`
A smooth drag slider for numbers like volume, price filters, or ratings, with an optional live value readout.
- **Props:** `k-model`, `min=0`, `max=100`, `step=1`, `label=''`, `showValue=false`, `unit=''`, `iconStart=''`, `iconEnd=''`, `color=''`, `disabled=false`
- **Events:** `@update:modelValue`, `@change`
```html
<edge-slider k-model="volume" min={0} max={100} step={5} label="Volume" unit="%" showValue></edge-slider>
```

---

## 6. Lists, Grids & Paging (7)

![The Lists, Grids & Paging elements, live.](images/edge-guide-6.png)

### `<edge-list>`
Ready-made mobile list rows — pass an `items` array for instant settings screens, or customize each row with the `item` slot.
- **Props:** `items=[]`, `inset=false`, `margin=12`, `divider=true`, `dense=false`, `header=''`, `footer=''`
- **Events:** `@select`
```html
<edge-list inset header="Settings" items={[
  { title: 'Notifications', icon: 'bell', chevron: true },
  { title: 'Privacy', icon: 'lock', chevron: true }
]} @select={openRow}></edge-list>
```

### `<edge-virtual-list>`
Keeps scrolling buttery-smooth when you have thousands of rows by rendering only the rows currently visible on screen.
- **Props:** `items=[]`, `itemHeight=56`, `height=0`, `overscan=6`
- **Events:** `@end`
```html
<edge-virtual-list items={rows} itemHeight={56} height={420} @end={loadMore}>
  <template k-slot:item="row"><div class="p-3">{row.title}</div></template>
</edge-virtual-list>
```

### `<edge-lazy-grid>`
A multi-column grid (great for product catalogs or photo galleries) that loads batches as the user scrolls down.
- **Props:** `items=[]`, `columns=2`, `min=0`, `gap=8`, `step=24`
- **Events:** `@more`
```html
<edge-lazy-grid items={photos} columns={2} gap={10} @more={loadMore}>
  <template k-slot:item="p"><edge-image src={p.url} ratio="1/1" radius={12}></edge-image></template>
</edge-lazy-grid>
```

### `<edge-accordion>`
Collapsible panels for FAQs, order details, or grouped settings.
- **Props:** `title=''`, `icon=''`, `k-model`, `items=[]`, `single=false`, `inset=false`
- **Events:** `@update:modelValue`, `@toggle`
```html
<edge-accordion title="Shipping Info" k-model="open">
  Delivered in 2–3 business days.
</edge-accordion>
```

### `<edge-carousel>`
A swipeable strip of cards where the next card peeks in from the edge so users immediately know they can swipe.
- **Props:** `items=[]`, `peek=28`, `gap=12`, `dots=true`, `autoplay=0`
- **Events:** `@change`
```html
<edge-carousel items={banners} dots @change={onSlide}>
  <template k-slot:item="b"><edge-image src={b.img} ratio="16/9" radius={16}></edge-image></template>
</edge-carousel>
```

### `<edge-pager>`
Full-width swipeable slides — ideal for onboarding screens or a photo viewer.
- **Props:** `k-model`, `count=0`, `dots=true`, `height=0`
- **Events:** `@update:modelValue`
```html
<edge-pager k-model="step" count={3} dots height={300}>
  <div>Slide 1</div>
  <div>Slide 2</div>
  <div>Slide 3</div>
</edge-pager>
```

### `<edge-refreshable>`
Adds the familiar pull-down-to-refresh gesture around any list or feed.
- **Props:** `refreshing=false`, `threshold=70`, `height=0`
- **Events:** `@refresh`
```html
<edge-refreshable refreshing={loading} @refresh={reload}>
  <edge-list items={orders}></edge-list>
</edge-refreshable>
```

---

## 7. Overlays & Menus (3)

![The Overlays & Menus elements, live.](images/edge-guide-7.png)

### `<edge-bottom-sheet>`
A drawer that slides up from the bottom of the phone — users can drag it back down to dismiss.
- **Props:** `k-model`, `title=''`, `subtitle=''`, `size='auto'`, `handle=true`, `closeButton=false`, `dismissible=true`
- **Events:** `@update:modelValue`, `@close`
```html
<edge-bottom-sheet k-model="sheetOpen" title="Filter">
  <edge-button label="Apply" full @click={apply}></edge-button>
</edge-bottom-sheet>
```

- **Customize CSS:** the sheet draws in a portal, so `class`, `:class`, `style` and `id` land on the panel itself. Put a rule in `frontend/theme.css` (it wins over the component's own styles), or change the tokens every sheet reads: `--edge-raised` (panel), `--edge-scrim` (the shade behind it) and `--edge-radius-xl` (its top corners).

```html
<edge-bottom-sheet k-model="shareOpen" class="share-sheet" style="--edge-radius-xl: 18px" title="Share">
  <edge-button label="Copy link" full @click={copy}></edge-button>
</edge-bottom-sheet>
```

```css
/* frontend/theme.css */
.share-sheet {
  background: linear-gradient(180deg, #ffffff, #f4f6f8);
  border-top: 2px solid var(--edge-accent);
}
```

For the grab bar, title, body or footer inside the panel, give the content you pass in its own class, or run `npx kreft publish edge EdgeBottomSheet` and edit its `<style scoped>`.

### `<edge-modal>`
A dialog box for confirmations, alerts, or quick forms, with a `footer` slot for action buttons.
- **Props:** `k-model`, `title=''`, `icon=''`, `tone='accent'`, `position='center'`, `fullscreen=false`, `dismissible=true`, `closeButton=true`
- **Events:** `@update:modelValue`, `@close`
```html
<edge-modal k-model="confirmOpen" title="Delete item?">
  This cannot be undone.
  <template k-slot:footer>
    <edge-button label="Delete" variant="danger" @click={remove}></edge-button>
  </template>
</edge-modal>
```

### `<edge-menu>`
Opens a compact menu from any trigger button — add `sheet` to make it slide up as a native-style bottom action sheet on phones.
- **Props:** `items=[]`, `align='end'`, `sheet=false`
- **Events:** `@select`, `@open`, `@close`
```html
<edge-menu sheet items={[{ label: 'Edit', id: 'edit' }, { label: 'Delete', id: 'del' }]} @select={onPick}>
  <edge-button icon="more" square variant="text"></edge-button>
</edge-menu>
```

---

## 8. Text, Media & Feedback (7)

![The Text, Media & Feedback elements, live.](images/edge-guide-8.png)

### `<edge-text>`
Consistent mobile typography with clean size steps, muted tones, and automatic multi-line truncation (`lines={2}`).
- **Props:** `value=''`, `size='md'` (`xs|sm|md|lg|xl|2xl`), `weight=400`, `color=''`, `muted=false`, `tone=''`, `align=''`, `lines=0`, `mono=false`, `upper=false`
```html
<edge-text size="lg" weight={700} lines={2}>Recent Activity</edge-text>
```

### `<edge-icon>`
Renders a built-in SVG icon by `name`, an image via `src`, or an emoji via `text`. Directional icons flip automatically in RTL.
- **Props:** `name=''`, `size=24`, `color=''`, `src=''`, `text=''`, `stroke=2`, `filled=false`, `mirror='auto'`
```html
<edge-icon name="heart" size={24} color="#e11d48"></edge-icon>
```

### `<edge-image>`
Lazy-loaded image that holds its aspect ratio so your mobile layout never jumps while photos load.
- **Props:** `src=''`, `alt=''`, `ratio=''`, `radius=0`, `round=false`, `fit='cover'`, `placeholder=''`, `width=0`, `height=0`
- **Events:** `@load`, `@error`
```html
<edge-image src="photo.jpg" ratio="16/9" radius={14}></edge-image>
```

### `<edge-badge>`
Small counter, status label, or pulsing notification dot to pin onto icons and tabs.
- **Props:** `value=''`, `dot=false`, `max=99`, `tone='danger'`, `soft=false`, `ring=false`, `pulse=false`
```html
<edge-badge value={5} tone="danger"></edge-badge>
<edge-badge dot pulse tone="success"></edge-badge>
```

### `<edge-progress-bar>`
Shows upload, sync, or step progress as either a horizontal bar or a ring (`circle`).
- **Props:** `value=0`, `max=100`, `height=6`, `color=''`, `tone='accent'`, `label=''`, `showValue=false`, `indeterminate=false`, `circle=false`, `size=64`
```html
<edge-progress-bar value={65} showValue></edge-progress-bar>
<edge-progress-bar circle value={80} showValue></edge-progress-bar>
```

### `<edge-activity-indicator>`
A lightweight loading spinner for busy states and data fetches.
- **Props:** `size=28`, `color=''`, `label='Loading'`, `thickness=3`
```html
<edge-activity-indicator size={32}></edge-activity-indicator>
```

### `<edge-shape>`
A colored circle, star, or rounded tile — handy for initials avatars and icon badges.
- **Props:** `shape='circle'`, `size=40`, `width=0`, `height=0`, `color=''`, `border=''`, `radius=12`
```html
<edge-shape shape="circle" size={44} color="#fb5f02">K</edge-shape>
```

---

## 9. Gestures, Map, Canvas & WebView (4)

![Gestures, the map, the canvas and the web view, live.](images/edge-guide-9.png)

### `<edge-gesture-area>`
Listens for touch gestures — taps, double-taps, long-presses, and swipes in any direction — around whatever you put inside it.
- **Events:** `@tap`, `@doubletap`, `@longpress`, `@swipe`, `@swipeleft`, `@swiperight`, `@swipeup`, `@swipedown`
```html
<edge-gesture-area @swipeleft={next} @swiperight={prev} @doubletap={like}>
  <edge-image src={photo} ratio="4/3"></edge-image>
</edge-gesture-area>
```

### `<edge-map>`
An interactive map card powered directly by OpenStreetMap tiles — zero API keys, zero map libraries, and works right out of the box.
- **Props:** `lat=2.0469`, `lng=45.3182`, `zoom=14`, `height=260`, `label=''`, `provider='osm'`, `showControls=true`
- **Events:** `@locate`, `@directions`
```html
<edge-map lat={2.0469} lng={45.3182} zoom={14} label="Mogadishu" @locate={onLocate}></edge-map>
```

### `<edge-canvas>`
A crisp high-DPI 2D drawing surface with pointer support — useful for signatures, charts, or simple sketches.
- **Props:** `width=0`, `height=200`, `redraw=0`
- **Events:** `@draw`, `@pointer`
```html
<edge-canvas height={220} redraw={tick} @draw={renderCanvas}></edge-canvas>
```

### `<edge-web-view>`
Embeds a local HTML file or web page right inside your mobile screen, with an optional compact header bar.
- **Props:** `src=''`, `height=0`, `sandbox='allow-scripts allow-forms allow-popups'`, `title='Web page'`, `showBar=true`
- **Events:** `@load`, `@error`
```html
<edge-web-view src="web-demo.html" height={420} title="Help"></edge-web-view>
```
