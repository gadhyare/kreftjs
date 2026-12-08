//! The admin area `kreft init laravel --auth` adds when you ask for it: an overview with counts and the newest users,
//! and a user list where an admin searches, makes or removes admins, verifies and deletes users.
//! Only users whose `is_admin` column is true get in; the first one is made with
//!
//! ```text
//! laravel kreft:admin you@example.com
//! ```
//!
//! The pages are in public/kreft/admin/. It is yours to change.

use laravel::auth::{Auth, Authenticate, Authenticated};
use laravel::console::{Console, command};
use laravel::http::{Next, middleware};
use laravel::model::update;
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::invalid;
use serde::Serialize;
use serde_json::{Value, json};

use crate::kreft;
use crate::models::User;

/// Adds /admin and /admin/users, for admins only.
pub fn routes(route: &mut Router) {
    route.middleware(Authenticate).middleware(only_admins).group(|route| {
        route.get("/admin", overview);
        route.get("/admin/users", users);
        route.patch("/admin/users/{user}", update_user);
        route.delete("/admin/users/{user}", delete_user);
    });
}

/// Answers 403 to a signed-in user who is not an admin. Put it after `Authenticate`.
#[middleware]
pub async fn only_admins(auth: Auth<User>, request: Request, next: Next) -> laravel::Result<Response> {
    match auth.user().await? {
        Some(user) if user.is_admin => Ok(next.run(request).await),
        _ => Err(laravel::abort(403)),
    }
}

/// What the admin pages show of a user: never the password hash or the remember token.
#[derive(Serialize)]
struct Row {
    id: u64,
    name: String,
    email: String,
    verified: bool,
    is_admin: bool,
    created_at: Timestamp,
}

/// What the sidebar shows of the admin who is looking.
fn signed_in(me: &User) -> Value {
    json!({ "name": me.name, "email": me.email, "is_admin": true })
}

fn row(user: User) -> Row {
    Row {
        id: user.id,
        name: user.name,
        email: user.email,
        verified: user.email_verified_at.is_some(),
        is_admin: user.is_admin,
        created_at: user.created_at,
    }
}

/// Counts the users and lists the newest five. Both are deferred: the page shows first.
pub async fn overview(me: Authenticated<User>, request: Request) -> laravel::Result<Response> {
    kreft::page("admin/Overview")
        .title("Admin")
        .prop("user", signed_in(&me))
        .defer("stats", stats)
        .defer("latest", async || {
            let users = User::query().order_by(User::id.desc()).limit(5).get().await?;
            Ok(users.into_iter().map(row).collect::<Vec<_>>())
        })
        .render(&request)
        .await
}

async fn stats() -> laravel::Result<Value> {
    let week_ago = laravel::now().minus(7.days());
    Ok(json!({
        "users": User::query().count().await?,
        "admins": User::query().filter(User::is_admin.eq(true)).count().await?,
        "unverified": User::query().filter(User::email_verified_at.is_null()).count().await?,
        "new_week": User::query().filter(User::created_at.ge(week_ago)).count().await?,
    }))
}

#[laravel::query]
pub struct UserSearch {
    #[default]
    search: String,
}

/// Lists the users, 20 a page, newest first; ?search= matches the name or the email.
pub async fn users(
    me: Authenticated<User>,
    Query(UserSearch { search }): Query<UserSearch>,
    request: Request,
) -> laravel::Result<Response> {
    let term = (!search.is_empty()).then(|| search.clone());
    let users = User::query()
        .filter(
            term.as_ref()
                .map(|term| User::name.contains(term) | User::email.contains(term)),
        )
        .order_by(User::id.desc())
        .paginate(20)
        .await?
        .with_query_string()
        .map(row);
    kreft::page("admin/Users")
        .title("Users · Admin")
        .prop("user", signed_in(&me))
        .prop("users", users)
        .prop("search", search)
        .prop("me", me.id)
        .render(&request)
        .await
}

#[laravel::input]
#[validate(authenticated)]
pub struct UserChange {
    #[serde(default)]
    is_admin: Option<bool>,
    #[serde(default)]
    verified: Option<bool>,
}

/// Makes a user an admin or not, and marks the email verified or not. An admin cannot remove their own admin rights,
/// so the app is never left without one by mistake.
pub async fn update_user(
    mut user: User,
    me: Authenticated<User>,
    Valid(change): Valid<UserChange>,
) -> laravel::Result<Redirect> {
    if let Some(is_admin) = change.is_admin {
        if !is_admin && user.id == me.id {
            invalid!(is_admin => "You cannot remove your own admin rights.");
        }
        update!(user { is_admin: is_admin }).await?;
    }
    match change.verified {
        Some(true) => {
            update!(user {
                email_verified_at: laravel::now()
            })
            .await?
        }
        Some(false) => {
            update!(user {
                email_verified_at: None::<Timestamp>
            })
            .await?
        }
        None => {}
    }
    Ok(Redirect::back().with("success", "Saved."))
}

/// Deletes another user. To delete your own account, use the profile page.
pub async fn delete_user(user: User, me: Authenticated<User>) -> laravel::Result<Redirect> {
    if user.id == me.id {
        invalid!(user => "Delete your own account from your profile page.");
    }
    let email = user.email.clone();
    user.delete().await?;
    Ok(Redirect::back().with("success", format!("{email} was deleted.")))
}

/// Let a user open the admin area (--remove takes it away).
#[command("kreft:admin")]
pub async fn make_admin(
    /// The email address of the user.
    email: String,
    /// Take admin rights away instead.
    #[arg(long)]
    remove: bool,
    console: &mut Console,
) -> laravel::Result<()> {
    // the register page saves emails in lowercase, so Jane@Example.com is found as jane@example.com
    let email = email.to_lowercase();
    let Some(mut user) = User::first_where(User::email.eq(&email)).await? else {
        return Err(laravel::Error::msg(format!(
            "no user has the email {email}: register first, then run this again"
        )));
    };
    update!(user { is_admin: !remove }).await?;
    if remove {
        console.success(format!("{email} can no longer open /admin."));
    } else {
        console.success(format!("{email} can now open /admin."));
    }
    Ok(())
}
