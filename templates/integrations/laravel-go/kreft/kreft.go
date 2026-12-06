// Package kreft returns .kreft pages from Laravel for Go handlers. A handler names a file in public/kreft/ and
// gives its props; public/js/kreft-bridge.js swaps pages without a full reload (Inertia-style):
//
//	func Index(r *web.Request) *web.Response {
//		return kreft.Page("Users").
//			Title("Users").
//			Prop("users", users).
//			Defer("stats", func() (any, error) { return stats.Summary(r) }).
//			Render(r)
//	}
//
// How this package and the bridge talk is written down in Kreft's docs/PAGE_PROTOCOL.md.
// `kreft init laravel` installed this file; it is yours to change. shared, below, is meant to be edited.
package kreft

import (
	"encoding/json"
	"fmt"
	"html/template"
	"net/http"
	"os"
	"regexp"
	"slices"
	"strings"

	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/web"
)

// shared returns props every page gets, such as the signed-in user. A page prop with the same key replaces a
// shared one. Everything returned here is sent to the browser: leave out what a visitor must not see.
func shared(r *web.Request) (map[string]any, error) {
	return map[string]any{}, nil
}

// appRoutes lists the app's routes for kreft.route() and kreft.call(). Register sets it once, when the app
// starts; every page render reads it.
var appRoutes func() []web.Route

// Register gives Kreft the app's named routes, so a page can write kreft.call('posts.update', id, data).
// Call it from services.New: kreft.Register(app).
func Register(app *laravel.App) {
	appRoutes = app.Routes
}

type propKind int

const (
	plain    propKind = iota // always sent (unless a partial reload leaves it out)
	deferred                 // sent as null first; the bridge asks for it right after the page shows
	lazy                     // sent only when a partial reload names it: kreft.reload({ only: ['logs'] })
	merged                   // a list the bridge appends to the one it has, for infinite scroll
)

type prop struct {
	key   string
	kind  propKind
	value any
	load  func() (any, error)
}

// PageResponse is a page being built. Make one with Page and finish it with Render.
type PageResponse struct {
	name  string
	title string
	props []prop
}

// Page starts a page response for the .kreft file name: "Users" is /kreft/Users.kreft, and a name that ends in
// .kreft is a path from public/ ("admin/Users.kreft").
func Page(name string) *PageResponse {
	return &PageResponse{name: name}
}

// Title sets the page title. Without one, the page name is used.
func (p *PageResponse) Title(title string) *PageResponse {
	p.title = title
	return p
}

// Prop adds a prop the page receives.
func (p *PageResponse) Prop(key string, value any) *PageResponse {
	return p.with(prop{key: key, kind: plain, value: value})
}

// Defer adds a prop that is slow to load: the page shows first, then the bridge asks for this prop.
func (p *PageResponse) Defer(key string, load func() (any, error)) *PageResponse {
	return p.with(prop{key: key, kind: deferred, load: load})
}

// Lazy adds a prop that is loaded only when the page asks for it with kreft.reload({ only: [key] }).
func (p *PageResponse) Lazy(key string, load func() (any, error)) *PageResponse {
	return p.with(prop{key: key, kind: lazy, load: load})
}

// Merge adds a list that is appended to the one the page has, not swapped ("load more", infinite scroll).
func (p *PageResponse) Merge(key string, value any) *PageResponse {
	return p.with(prop{key: key, kind: merged, value: value})
}

func (p *PageResponse) with(added prop) *PageResponse {
	p.props = slices.DeleteFunc(p.props, func(existing prop) bool { return existing.key == added.key })
	p.props = append(p.props, added)
	return p
}

// Render answers a first visit with the HTML page (resources/views/kreft.html), and a visit from the bridge
// with the page as JSON.
func (p *PageResponse) Render(r *web.Request) *web.Response {
	src, err := pageSrc(p.name)
	if err != nil {
		return web.Fail(err)
	}
	title := p.title
	if title == "" {
		title = p.name
	}
	v := readVisit(r)
	props, err := p.allProps(r)
	if err != nil {
		return web.Fail(err)
	}
	result, err := resolve(props, v)
	if err != nil {
		return web.Fail(err)
	}

	if v.isKreft {
		page := map[string]any{
			"component": p.name,
			"src":       src,
			"props":     result.props,
			"title":     title,
			"url":       v.url,
			"deferred":  result.deferred,
			"merge":     result.merge,
		}
		return web.JSON(page).WithHeader("X-Kreft", "true").WithHeader("Vary", "X-Kreft")
	}

	if len(result.deferred) > 0 {
		result.props["__deferred"] = result.deferred
	}
	propsJSON, err := jsonForHTML(result.props)
	if err != nil {
		return web.Fail(err)
	}
	routesJSON, err := jsonForHTML(routeTable())
	if err != nil {
		return web.Fail(err)
	}
	shell := shellData{
		Src:     src,
		Title:   title,
		Props:   propsJSON,
		Routes:  routesJSON,
		Version: assetVersion(r),
	}
	return web.View("kreft", shell).WithHeader("Vary", "X-Kreft")
}

// shellData is what resources/views/kreft.html reads.
type shellData struct {
	Src     string
	Title   string
	Props   template.JS
	Routes  template.JS
	Version int64
}

// allProps returns the shared props, then this page's props over them, then the flash messages.
func (p *PageResponse) allProps(r *web.Request) ([]prop, error) {
	sharedProps, err := shared(r)
	if err != nil {
		return nil, err
	}
	all := &PageResponse{}
	for key, value := range sharedProps {
		all.with(prop{key: key, kind: plain, value: value})
	}
	for _, pageProp := range p.props {
		all.with(pageProp)
	}
	if flash := flashMessages(r); flash != nil && !slices.ContainsFunc(all.props, isKey("flash")) {
		all.with(prop{key: "flash", kind: plain, value: flash})
	}
	return all.props, nil
}

func isKey(key string) func(prop) bool {
	return func(p prop) bool { return p.key == key }
}

// Location sends the browser to a page that is not a Kreft page (another site, a download), as a full page load.
func Location(r *web.Request, url string) *web.Response {
	safe, err := safeLocation(url)
	if err != nil {
		return web.Fail(err)
	}
	if isKreftVisit(r) {
		return web.Text("").WithStatus(http.StatusConflict).WithHeader("X-Kreft-Location", safe)
	}
	return web.Redirect(safe)
}

// visit is what the request asks for: a full page or JSON, and for a partial reload, which props.
type visit struct {
	isKreft bool
	only    []string // nil when the request does not name props to send
	except  []string // nil when the request does not name props to leave out
	url     string
}

func readVisit(r *web.Request) visit {
	v := visit{isKreft: isKreftVisit(r), url: r.URL.RequestURI()}
	// The bridge sends the partial headers only together with X-Kreft; a plain visit always gets every prop.
	if v.isKreft {
		v.only = propKeys(r.Header.Get("X-Kreft-Partial-Data"))
		v.except = propKeys(r.Header.Get("X-Kreft-Partial-Except"))
	}
	return v
}

func (v visit) isPartial() bool {
	return v.only != nil || v.except != nil
}

// sends reports whether a partial reload sends the prop: in only (when given) and not in except (when given).
func (v visit) sends(key string) bool {
	if v.only != nil && !slices.Contains(v.only, key) {
		return false
	}
	if v.except != nil && slices.Contains(v.except, key) {
		return false
	}
	return true
}

type resolved struct {
	props    map[string]any
	deferred []string
	merge    []string
}

// resolve turns props into values, loading a deferred or lazy prop only when this request sends it.
func resolve(props []prop, v visit) (resolved, error) {
	result := resolved{props: map[string]any{}, deferred: []string{}, merge: []string{}}
	for _, p := range props {
		if !v.sends(p.key) {
			continue
		}
		if p.kind == lazy && !slices.Contains(v.only, p.key) {
			continue
		}
		if p.kind == deferred && !v.isPartial() {
			result.deferred = append(result.deferred, p.key)
			result.props[p.key] = nil
			continue
		}
		if p.kind == merged {
			result.merge = append(result.merge, p.key)
		}
		value, err := p.valueNow()
		if err != nil {
			return resolved{}, fmt.Errorf("the Kreft prop %q could not be loaded: %w", p.key, err)
		}
		result.props[p.key] = value
	}
	return result, nil
}

func (p prop) valueNow() (any, error) {
	if p.load == nil {
		return p.value, nil
	}
	return p.load()
}

// flashMessages returns the session's flash messages, which the bridge shows as a toast, or nil when none.
func flashMessages(r *web.Request) map[string]any {
	if !r.HasSession() {
		return nil
	}
	flash := map[string]any{}
	for _, key := range []string{"success", "error", "status"} {
		if message := r.Session().Get(key); message != nil {
			flash[key] = message
		}
	}
	if len(flash) == 0 {
		return nil
	}
	return flash
}

func isKreftVisit(r *web.Request) bool {
	return r.Header.Get("X-Kreft") == "true"
}

func propKeys(header string) []string {
	if header == "" {
		return nil
	}
	keys := []string{}
	for key := range strings.SplitSeq(header, ",") {
		if key = strings.TrimSpace(key); key != "" {
			keys = append(keys, key)
		}
	}
	return keys
}

var urlScheme = regexp.MustCompile(`^[a-zA-Z][a-zA-Z0-9+.-]*:`)

// pageSrc returns the .kreft file the browser fetches for a page name. The name must not reach outside public/.
func pageSrc(name string) (string, error) {
	clean := strings.ReplaceAll(strings.TrimSpace(name), `\`, "/")
	if strings.Contains(clean, "..") || urlScheme.MatchString(clean) {
		return "", fmt.Errorf(
			"the Kreft page name %q is not allowed: it may not contain \"..\" or start with a URL scheme. "+
				"Use a name like \"Users\" or \"admin/Users\" for public/kreft/admin/Users.kreft", name)
	}
	clean = strings.TrimLeft(clean, "/")
	if strings.HasSuffix(clean, ".kreft") {
		return "/" + clean, nil
	}
	return "/kreft/" + clean + ".kreft", nil
}

func safeLocation(url string) (string, error) {
	clean := strings.TrimSpace(strings.NewReplacer("\r", "", "\n", "").Replace(url))
	lower := strings.ToLower(clean)
	if strings.HasPrefix(clean, "/") || strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") {
		return clean, nil
	}
	return "", fmt.Errorf("kreft.Location was given %q. Pass a path that starts with / or an http(s) URL", url)
}

// jsonForHTML returns JSON that is safe inside a <script> element. encoding/json writes <, > and & as <,
// > and &, so a prop holding </script> cannot end the element early.
func jsonForHTML(value any) (template.JS, error) {
	text, err := json.Marshal(value)
	if err != nil {
		return "", fmt.Errorf("the Kreft props cannot be turned into JSON: %w", err)
	}
	return template.JS(text), nil
}

type routeEntry struct {
	URI     string   `json:"uri"`
	Methods []string `json:"methods"`
}

// routeParameter matches {post:slug} and {path...}, which the bridge reads as {post} and {path}.
var routeParameter = regexp.MustCompile(`\{([A-Za-z_][A-Za-z0-9_]*)(\?)?(?::[^}]*|\.\.\.)?\}`)

// routeTable returns the named routes for window.__KREFT_ROUTES__. It is public (it is in the page source), so
// only named routes are listed: give a route a name with .Name("posts.update") to call it from a page.
func routeTable() map[string]routeEntry {
	table := map[string]routeEntry{}
	if appRoutes == nil {
		return table
	}
	for _, route := range appRoutes() {
		if route.Name == "" || route.Domain != "" {
			continue
		}
		methods := slices.DeleteFunc(slices.Clone(route.Methods), func(m string) bool { return m == http.MethodHead })
		if len(methods) == 0 {
			methods = []string{http.MethodGet}
		}
		table[route.Name] = routeEntry{URI: routeParameter.ReplaceAllString(route.URI, "{$1$2}"), Methods: methods}
	}
	return table
}

// assetVersion changes when public/js/kreftjs.js or kreft-bridge.js is replaced, so a browser does not keep an
// old copy.
func assetVersion(r *web.Request) int64 {
	app := config.From(r).App
	var newest int64 = 1
	for _, file := range []string{"kreftjs.js", "kreft-bridge.js"} {
		info, err := os.Stat(app.PublicPath("js", file))
		if err != nil {
			continue // the file is missing: the page shows that in the browser console
		}
		newest = max(newest, info.ModTime().Unix())
	}
	return newest
}
