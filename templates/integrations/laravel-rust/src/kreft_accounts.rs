//! The pages of Laravel's starter kits for a Laravel for Rust app, as .kreft pages: log in, register, log out, forgot
//! and reset password, email verification, a dashboard and a profile page.
//! `kreft init laravel --auth` installed this file, added `crate::kreft_accounts::routes(route)` to
//! src/routes/web.rs, and put the pages in public/kreft/auth/. It is yours to change.
//!
//! After a login, a registration, a logout or a password reset the session gets a new ID and CSRF token, so those
//! answers load the next page in full (`kreft::location`) instead of swapping it: the page then has the new token.

use laravel::auth::{
    Auth, Authenticate, Authenticated, EmailVerification, InvalidVerificationLink, MustVerifyEmail, Passwords,
    RedirectIfAuthenticated,
};
use laravel::hash::Password;
use laravel::http::middleware::Throttle;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::time::Timestamp;
use laravel::url::InvalidSignature;
use laravel::validation::{ValidRequest, invalid};
use serde_json::{Value, json};

use crate::kreft;
use crate::models::User;

/// Adds the account pages. Laravel finds the login, home, reset and verification pages by their
/// `#[laravel::auth::page(…)]` marks.
pub fn routes(route: &mut Router) {
    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", show_login);
        route.post("/login", login);
        route.get("/register", show_register);
        route.post("/register", register);
        route.get("/forgot-password", show_forgot_password);
        route.post("/forgot-password", send_reset_link);
        route.get("/reset-password/{token}", show_reset_password);
        route.post("/reset-password", reset_password);
    });

    route.middleware(Authenticate).group(|route| {
        route.post("/logout", logout);
        route.get("/email/verify", verification_notice);
        route
            .post("/email/verification-notification", resend_verification)
            .middleware(Throttle::per_minute(6).bucket("verification-resend"));
        route
            .get("/email/verify/{id}/{hash}", verify)
            .middleware(Throttle::per_minute(6).bucket("verification-verify"));
        route.get("/dashboard", dashboard);
        route.get("/profile", edit_profile);
        route.patch("/profile", update_profile);
        route.put("/password", update_password);
        route.delete("/profile", delete_account);
    });
}

/// The page a guest tried to open before logging in (Laravel keeps it in the session), or `fallback`.
fn intended_or(session: &Session, fallback: &str) -> String {
    session
        .pull::<String>("url.intended")
        .filter(|url| !url.is_empty())
        .unwrap_or_else(|| fallback.to_owned())
}

/* ---------- logging in ---------- */

#[laravel::input]
#[validate(anyone)]
pub struct LoginForm {
    #[transform(lowercase)]
    #[validate(required, email)]
    email: String,
    #[validate(required)]
    password: Password,
    #[serde(default)]
    remember: bool,
}

#[laravel::auth::page(login)]
pub async fn show_login(request: Request) -> laravel::Result<Response> {
    kreft::page("auth/Login").title("Sign in").render(&request).await
}

/// Allows five wrong passwords a minute for an email from one address, then asks to wait.
pub async fn login(auth: Auth<User>, session: Session, form: ValidRequest<LoginForm>) -> laravel::Result<Response> {
    let limit = Limit::per_minute(5);
    let key = format!("login:{}|{}", form.email.to_lowercase(), form.request().ip());
    rate_limit::check(&key, limit).await??;
    if let Err(error) = auth.attempt(&form.email, &form.password).remember(form.remember).await {
        rate_limit::hit(&key, limit).await?;
        return Err(error);
    }
    rate_limit::clear(&key).await?;
    kreft::location(form.request(), &intended_or(&session, "/dashboard"))
}

pub async fn logout(auth: Auth<User>, request: Request) -> laravel::Result<Response> {
    auth.logout().await?;
    kreft::location(&request, "/")
}

/* ---------- registering ---------- */

#[laravel::input]
#[validate(anyone)]
pub struct RegisterForm {
    #[validate(required, max_length(255))]
    name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(255), unique(User::email))]
    email: String,
    #[validate(required, password, confirmed)]
    password: Password,
}

pub async fn show_register(request: Request) -> laravel::Result<Response> {
    kreft::page("auth/Register").title("Register").render(&request).await
}

/// Makes the account, logs it in and sends the email verification link.
pub async fn register(
    auth: Auth<User>,
    verification: EmailVerification<User>,
    form: ValidRequest<RegisterForm>,
) -> laravel::Result<Response> {
    let user = create!(User {
        name: &form.name,
        email: &form.email,
        password: &form.password,
    })
    .await?;
    auth.login(&user).await?;
    verification.send_link(&user).await?;
    kreft::location(form.request(), "/dashboard")
}

/* ---------- forgotten passwords ---------- */

#[laravel::input]
#[validate(anyone)]
pub struct ForgotPasswordForm {
    #[transform(lowercase)]
    #[validate(required, email)]
    email: String,
}

pub async fn show_forgot_password(request: Request) -> laravel::Result<Response> {
    kreft::page("auth/ForgotPassword")
        .title("Forgot password")
        .render(&request)
        .await
}

/// Answers the same whether the email has an account or not, so the form does not tell who is a user.
pub async fn send_reset_link(
    passwords: Passwords<User>,
    Valid(form): Valid<ForgotPasswordForm>,
) -> laravel::Result<Redirect> {
    passwords.send_reset_link(&form.email).await?;
    Ok(Redirect::back().with(
        "status",
        "If that email has an account, we've sent it a link to reset the password.",
    ))
}

#[laravel::query]
pub struct ResetLink {
    #[default]
    email: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct ResetPasswordForm {
    #[validate(required)]
    token: String,
    #[transform(lowercase)]
    #[validate(required, email)]
    email: String,
    #[validate(required, password, confirmed)]
    password: Password,
}

#[laravel::auth::page(reset_password)]
pub async fn show_reset_password(
    Params(token): Params<String>,
    Query(ResetLink { email }): Query<ResetLink>,
    request: Request,
) -> laravel::Result<Response> {
    kreft::page("auth/ResetPassword")
        .title("Reset password")
        .prop("token", token)
        .prop("email", email)
        .render(&request)
        .await
}

pub async fn reset_password(
    passwords: Passwords<User>,
    session: Session,
    form: ValidRequest<ResetPasswordForm>,
) -> laravel::Result<Response> {
    passwords.reset(&form.email, &form.token, &form.password).await?;
    session.flash("status", "Your password has been reset. Log in with the new one.");
    kreft::location(form.request(), "/login")
}

/* ---------- email verification ---------- */

#[laravel::auth::page(verification_notice)]
pub async fn verification_notice(
    user: Authenticated<User>,
    session: Session,
    request: Request,
) -> laravel::Result<Response> {
    if user.has_verified_email() {
        return kreft::location(&request, &intended_or(&session, "/dashboard"));
    }
    kreft::page("auth/VerifyEmail")
        .title("Verify your email")
        .prop("email", &user.email)
        .render(&request)
        .await
}

pub async fn resend_verification(
    user: Authenticated<User>,
    verification: EmailVerification<User>,
    request: Request,
) -> laravel::Result<Response> {
    if user.has_verified_email() {
        return kreft::location(&request, "/dashboard");
    }
    verification.send_link(&user).await?;
    Ok(Redirect::back()
        .with("status", "We've sent you a new verification link.")
        .into_response())
}

/// The link in the email. An old or changed link goes back to the notice page, which can send a new one.
#[laravel::auth::page(verify_email)]
pub async fn verify(verification: EmailVerification<User>, session: Session) -> laravel::Result<Redirect> {
    if let Err(error) = verification.verify().await {
        if error.is::<InvalidSignature>() || error.is::<InvalidVerificationLink>() {
            return Ok(Redirect::to("/email/verify").with(
                "error",
                "That verification link has expired or is not valid. Ask for a new one below.",
            ));
        }
        return Err(error);
    }
    Ok(Redirect::to(intended_or(&session, "/dashboard")).with("success", "Your email is verified."))
}

/* ---------- dashboard and profile ---------- */

/// What the pages get of the signed-in user: never the password hash or the remember token.
/// `is_admin` shows the Admin link; `kreft init laravel --auth --admin` makes it read `user.is_admin`.
fn account(user: &User) -> Value {
    json!({
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "verified": user.email_verified_at.is_some(),
        "is_admin": false, // kreft:is-admin
    })
}

#[laravel::auth::page(home)]
pub async fn dashboard(user: Authenticated<User>, request: Request) -> laravel::Result<Response> {
    kreft::page("auth/Dashboard")
        .title("Dashboard")
        .prop("user", account(&user))
        .render(&request)
        .await
}

pub async fn edit_profile(user: Authenticated<User>, request: Request) -> laravel::Result<Response> {
    kreft::page("auth/Profile")
        .title("Profile")
        .prop("user", account(&user))
        .render(&request)
        .await
}

#[laravel::input]
#[validate(authenticated)]
pub struct ProfileForm {
    #[validate(required, max_length(255))]
    name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(255))]
    email: String,
}

/// Saves the name and email. Another account may not have the email, and a new email must be verified again.
pub async fn update_profile(
    user: Authenticated<User>,
    verification: EmailVerification<User>,
    Valid(form): Valid<ProfileForm>,
) -> laravel::Result<Redirect> {
    let taken = User::query()
        .filter(User::email.eq(&form.email) & User::id.ne(user.id))
        .exists()
        .await?;
    if taken {
        invalid!(email => "The email has already been taken.");
    }
    let mut user = (*user).clone();
    let email_changed = form.email != user.email;
    update!(user {
        name: &form.name,
        email: &form.email
    })
    .await?;
    if email_changed {
        update!(user {
            email_verified_at: None::<Timestamp>
        })
        .await?;
        verification.send_link(&user).await?;
    }
    Ok(Redirect::back().with("success", "Profile saved."))
}

#[laravel::input]
#[validate(authenticated)]
pub struct PasswordForm {
    #[validate(required, current_password)]
    current_password: Password,
    #[validate(required, password, confirmed)]
    password: Password,
}

/// Keeps this device logged in and logs out every other one.
pub async fn update_password(auth: Auth<User>, Valid(form): Valid<PasswordForm>) -> laravel::Result<Redirect> {
    auth.update_password(&form.password).await?;
    Ok(Redirect::back().with("success", "Password changed."))
}

#[laravel::input]
#[validate(authenticated)]
pub struct DeleteAccountForm {
    #[validate(required, current_password)]
    password: Password,
}

/// Asks for the password, logs out and deletes the account.
pub async fn delete_account(
    user: Authenticated<User>,
    auth: Auth<User>,
    form: ValidRequest<DeleteAccountForm>,
) -> laravel::Result<Response> {
    let user = (*user).clone();
    auth.logout().await?;
    user.delete().await?;
    kreft::location(form.request(), "/")
}
