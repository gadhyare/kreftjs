//! Kreft pages for Laravel for Rust: a handler returns a `.kreft` file from `public/kreft/` with its props, and
//! `public/js/kreft-bridge.js` swaps pages without a full reload (Inertia-style).
//!
//! ```rust,ignore
//! use crate::kreft;
//!
//! pub async fn index(request: Request) -> laravel::Result<Response> {
//!     kreft::page("Users")
//!         .title("Users")
//!         .prop("users", User::query().get().await?)
//!         .defer("stats", async || Ok(stats::summary().await?))
//!         .render(&request)
//!         .await
//! }
//! ```
//!
//! How this file and the bridge talk is written down in Kreft's `docs/PAGE_PROTOCOL.md`.
//! `kreft init laravel` installed this file; it is yours to change. The two items below the imports are meant to
//! be edited for your app.

use std::future::Future;
use std::pin::Pin;
use std::time::UNIX_EPOCH;

use laravel::http::Response;
use laravel::prelude::*;
use serde::Serialize;
use serde_json::{Map, Value, json};

/// Props every page gets, such as the signed-in user. A page prop with the same key replaces a shared one.
/// Everything returned here is sent to the browser: leave out what a visitor must not see.
async fn shared(request: &Request) -> laravel::Result<Map<String, Value>> {
    let _ = request;
    Ok(Map::new())
}

/// The routes that `kreft.route()` and `kreft.call()` may use in a page. Laravel for Rust cannot list its routes
/// from code, so write the ones your pages call here. The name is any string; the handler path that
/// `laravel route:list` prints (`posts::update`) is a good choice. This table is public: it is in the page source.
const ROUTES: &[KreftRoute] = &[
    // KreftRoute {
    //     name: "posts::update",
    //     uri: "/posts/{post}",
    //     methods: &["PUT", "PATCH"],
    // },
];

pub struct KreftRoute {
    pub name: &'static str,
    pub uri: &'static str,
    pub methods: &'static [&'static str],
}

/// Starts a page response for the `.kreft` file `name`: `Users` is `/kreft/Users.kreft`, and a name that ends in
/// `.kreft` is a path from `public/` (`admin/Users.kreft`).
pub fn page(name: &str) -> Page {
    Page {
        name: name.to_owned(),
        title: None,
        props: Vec::new(),
    }
}

/// Sends the browser to a page that is not a Kreft page (another site, a download), as a full page load.
pub fn location(request: &Request, url: &str) -> laravel::Result<Response> {
    let url = safe_location(url)?;
    if is_kreft_visit(request) {
        return Ok((StatusCode::CONFLICT, "")
            .into_response()
            .with_header("x-kreft-location", url));
    }
    Ok(Redirect::to(url).into_response())
}

type Loader = Box<dyn FnOnce() -> Pin<Box<dyn Future<Output = laravel::Result<Value>> + Send>> + Send>;

enum Prop {
    /// Always sent (unless a partial reload leaves it out).
    Plain(Value),
    /// Sent as `null` first; the bridge asks for it right after the page shows.
    Defer(Loader),
    /// Sent only when a partial reload names it: `kreft.reload({ only: ['logs'] })`.
    Lazy(Loader),
    /// A list the bridge appends to the one it has, for infinite scroll.
    Merge(Value),
}

pub struct Page {
    name: String,
    title: Option<String>,
    props: Vec<(String, laravel::Result<Prop>)>,
}

impl Page {
    /// The page title. Without one, the page name is used.
    pub fn title(mut self, title: impl Into<String>) -> Self {
        self.title = Some(title.into());
        self
    }

    pub fn prop(self, key: &str, value: impl Serialize) -> Self {
        let prop = to_json(key, value).map(Prop::Plain);
        self.with(key, prop)
    }

    /// A prop that is slow to load: the page shows first, then the bridge asks for this prop.
    pub fn defer<F, Fut, T>(self, key: &str, load: F) -> Self
    where
        F: FnOnce() -> Fut + Send + 'static,
        Fut: Future<Output = laravel::Result<T>> + Send + 'static,
        T: Serialize,
    {
        let prop = Prop::Defer(loader(key, load));
        self.with(key, Ok(prop))
    }

    /// A prop that is loaded only when the page asks for it with `kreft.reload({ only: [key] })`.
    pub fn lazy<F, Fut, T>(self, key: &str, load: F) -> Self
    where
        F: FnOnce() -> Fut + Send + 'static,
        Fut: Future<Output = laravel::Result<T>> + Send + 'static,
        T: Serialize,
    {
        let prop = Prop::Lazy(loader(key, load));
        self.with(key, Ok(prop))
    }

    /// A list that is appended to the one the page has, not swapped (infinite scroll, "load more").
    pub fn merge(self, key: &str, value: impl Serialize) -> Self {
        let prop = to_json(key, value).map(Prop::Merge);
        self.with(key, prop)
    }

    fn with(mut self, key: &str, prop: laravel::Result<Prop>) -> Self {
        self.props.retain(|(existing, _)| existing != key);
        self.props.push((key.to_owned(), prop));
        self
    }

    /// Answers a first visit with the HTML page (`resources/views/kreft.html`), and a visit from the bridge with
    /// the page as JSON.
    pub async fn render(self, request: &Request) -> laravel::Result<Response> {
        let name = self.name.clone();
        let src = page_src(&name)?;
        let title = self.title.clone().unwrap_or_else(|| name.clone());
        let visit = Visit::read(request);
        let mut props = self.all_props(request).await?;
        add_flash(request, &mut props);
        let resolved = resolve(props, &visit).await?;

        if visit.is_kreft {
            let page = json!({
                "component": name,
                "src": src,
                "props": resolved.props,
                "title": title,
                "url": visit.url,
                "deferred": resolved.deferred,
                "merge": resolved.merge,
            });
            return Ok(Json(page)
                .into_response()
                .with_header("x-kreft", "true")
                .with_header("vary", "X-Kreft"));
        }

        let mut first_props = resolved.props;
        if !resolved.deferred.is_empty() {
            first_props.insert("__deferred".into(), json!(resolved.deferred));
        }
        let shell = view(
            "kreft",
            data! {
                src => src,
                title => title,
                props_json => json_for_html(&first_props)?,
                routes_json => json_for_html(&routes_table())?,
                version => asset_version(),
            },
        );
        Ok(shell.into_response().with_header("vary", "X-Kreft"))
    }

    /// The shared props, then this page's props over them.
    async fn all_props(self, request: &Request) -> laravel::Result<Vec<(String, Prop)>> {
        let mut all: Vec<(String, Prop)> = Vec::new();
        for (key, value) in shared(request).await? {
            all.push((key, Prop::Plain(value)));
        }
        for (key, prop) in self.props {
            let prop = prop?;
            all.retain(|(existing, _)| *existing != key);
            all.push((key, prop));
        }
        Ok(all)
    }
}

/// What the request asks for: a full page or JSON, and for a partial reload, which props.
struct Visit {
    is_kreft: bool,
    only: Option<Vec<String>>,
    except: Option<Vec<String>>,
    url: String,
}

impl Visit {
    fn read(request: &Request) -> Self {
        let is_kreft = is_kreft_visit(request);
        // The bridge sends the partial headers only together with X-Kreft; a plain visit always gets every prop.
        let partial_keys = |header: &str| {
            if is_kreft {
                request.header(header).map(prop_keys)
            } else {
                None
            }
        };
        Visit {
            is_kreft,
            only: partial_keys("x-kreft-partial-data"),
            except: partial_keys("x-kreft-partial-except"),
            url: request
                .uri()
                .path_and_query()
                .map(|part| part.as_str().to_owned())
                .unwrap_or_else(|| "/".into()),
        }
    }

    fn is_partial(&self) -> bool {
        self.only.is_some() || self.except.is_some()
    }

    /// A partial reload sends a prop only when it is in `only` (if given) and not in `except` (if given).
    fn sends(&self, key: &str) -> bool {
        if let Some(only) = &self.only
            && !only.iter().any(|k| k == key)
        {
            return false;
        }
        if let Some(except) = &self.except
            && except.iter().any(|k| k == key)
        {
            return false;
        }
        true
    }

    fn names(&self, key: &str) -> bool {
        self.only.as_ref().is_some_and(|keys| keys.iter().any(|k| k == key))
    }
}

#[derive(Default)]
struct Resolved {
    props: Map<String, Value>,
    deferred: Vec<String>,
    merge: Vec<String>,
}

/// Turns props into values, loading a deferred or lazy prop only when this request sends it.
async fn resolve(props: Vec<(String, Prop)>, visit: &Visit) -> laravel::Result<Resolved> {
    let mut resolved = Resolved::default();
    for (key, prop) in props {
        if !visit.sends(&key) {
            continue;
        }
        let value = match prop {
            Prop::Plain(value) => value,
            Prop::Merge(value) => {
                resolved.merge.push(key.clone());
                value
            }
            Prop::Defer(_) if !visit.is_partial() => {
                resolved.deferred.push(key.clone());
                Value::Null
            }
            Prop::Defer(load) => load().await?,
            Prop::Lazy(load) if visit.names(&key) => load().await?,
            Prop::Lazy(_) => continue,
        };
        resolved.props.insert(key, value);
    }
    Ok(resolved)
}

/// Adds the session's flash messages as the `flash` prop, which the bridge shows as a toast.
fn add_flash(request: &Request, props: &mut Vec<(String, Prop)>) {
    if props.iter().any(|(key, _)| key == "flash") {
        return;
    }
    let Ok(session) = request.session() else { return };
    let mut flash = Map::new();
    for key in ["success", "error", "status"] {
        if let Some(message) = session.get::<String>(key) {
            flash.insert(key.into(), Value::String(message));
        }
    }
    if !flash.is_empty() {
        props.push(("flash".into(), Prop::Plain(Value::Object(flash))));
    }
}

fn is_kreft_visit(request: &Request) -> bool {
    request.header("x-kreft") == Some("true")
}

fn prop_keys(header: &str) -> Vec<String> {
    header
        .split(',')
        .map(str::trim)
        .filter(|key| !key.is_empty())
        .map(str::to_owned)
        .collect()
}

fn to_json(key: &str, value: impl Serialize) -> laravel::Result<Value> {
    serde_json::to_value(value)
        .map_err(|error| laravel::Error::msg(format!("The Kreft prop \"{key}\" cannot be turned into JSON: {error}")))
}

fn loader<F, Fut, T>(key: &str, load: F) -> Loader
where
    F: FnOnce() -> Fut + Send + 'static,
    Fut: Future<Output = laravel::Result<T>> + Send + 'static,
    T: Serialize,
{
    let key = key.to_owned();
    Box::new(move || Box::pin(async move { to_json(&key, load().await?) }))
}

/// The `.kreft` file the browser fetches for a page name. The name must not reach outside `public/`.
fn page_src(name: &str) -> laravel::Result<String> {
    let name = name.trim().replace('\\', "/");
    if name.contains("..") || has_url_scheme(&name) {
        return Err(laravel::Error::msg(format!(
            "The Kreft page name \"{name}\" is not allowed: it may not contain \"..\" or start with a URL scheme. \
             Use a name like \"Users\" or \"admin/Users\" for public/kreft/admin/Users.kreft."
        )));
    }
    let name = name.trim_start_matches('/');
    if name.ends_with(".kreft") {
        return Ok(format!("/{name}"));
    }
    Ok(format!("/kreft/{name}.kreft"))
}

fn has_url_scheme(name: &str) -> bool {
    let Some((scheme, _)) = name.split_once(':') else {
        return false;
    };
    let mut letters = scheme.chars();
    let starts_with_letter = letters.next().is_some_and(|c| c.is_ascii_alphabetic());
    starts_with_letter && letters.all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '.' | '-'))
}

fn safe_location(url: &str) -> laravel::Result<String> {
    let url = url.replace(['\r', '\n'], "");
    let url = url.trim();
    let lower = url.to_ascii_lowercase();
    if url.starts_with('/') || lower.starts_with("http://") || lower.starts_with("https://") {
        return Ok(url.to_owned());
    }
    Err(laravel::Error::msg(format!(
        "kreft::location() was given \"{url}\". Pass a path that starts with / or an http(s) URL."
    )))
}

/// JSON that is safe inside a `<script>` element: a prop holding `</script>` must not end it early.
fn json_for_html(value: &impl Serialize) -> laravel::Result<String> {
    let text = serde_json::to_string(value)
        .map_err(|error| laravel::Error::msg(format!("The Kreft props cannot be turned into JSON: {error}")))?;
    Ok(text.replace('<', "\\u003c").replace('>', "\\u003e"))
}

fn routes_table() -> Map<String, Value> {
    ROUTES
        .iter()
        .map(|route| {
            (
                route.name.to_owned(),
                json!({ "uri": route.uri, "methods": route.methods }),
            )
        })
        .collect()
}

/// Changes when public/js/kreftjs.js or kreft-bridge.js is replaced, so a browser does not keep an old copy.
fn asset_version() -> u64 {
    let app = &laravel::config().app;
    ["js/kreftjs.js", "js/kreft-bridge.js"]
        .iter()
        .filter_map(|file| std::fs::metadata(app.public_path(file)).ok()?.modified().ok())
        .filter_map(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .map(|age| age.as_secs())
        .max()
        .unwrap_or(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_name_becomes_a_file_in_public_kreft() {
        assert_eq!(page_src("Users").unwrap(), "/kreft/Users.kreft");
        assert_eq!(page_src("admin\\Users").unwrap(), "/kreft/admin/Users.kreft");
        assert_eq!(page_src("admin/Users.kreft").unwrap(), "/admin/Users.kreft");
    }

    #[test]
    fn a_page_name_that_leaves_public_is_refused() {
        for name in ["../secret", "javascript:alert(1)", "https://evil.test/x.kreft"] {
            assert!(page_src(name).is_err(), "{name} is refused");
        }
    }

    #[test]
    fn props_written_into_html_cannot_end_the_script_element() {
        let text = json_for_html(&json!({ "bio": "</script><b>hi</b>" })).unwrap();
        assert!(!text.contains('<') && !text.contains('>'));
        assert_eq!(
            serde_json::from_str::<Value>(&text).unwrap()["bio"],
            "</script><b>hi</b>"
        );
    }

    #[test]
    fn location_accepts_paths_and_web_urls_only() {
        assert_eq!(safe_location("/files/1").unwrap(), "/files/1");
        assert_eq!(safe_location("https://example.com\r\n").unwrap(), "https://example.com");
        assert!(safe_location("javascript:alert(1)").is_err());
    }

    #[test]
    fn a_partial_reload_sends_only_the_listed_props() {
        let visit = Visit {
            is_kreft: true,
            only: Some(prop_keys("users, stats")),
            except: None,
            url: "/".into(),
        };
        assert!(visit.sends("users") && visit.sends("stats") && !visit.sends("flash"));
        let visit = Visit {
            is_kreft: true,
            only: None,
            except: Some(prop_keys("stats")),
            url: "/".into(),
        };
        assert!(visit.sends("users") && !visit.sends("stats"));
    }
}
