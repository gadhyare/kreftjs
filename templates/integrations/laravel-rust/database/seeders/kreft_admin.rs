use laravel::config::Env;
use laravel::db::seeder;
use laravel::hash::{MAX_PASSWORD_BYTES, PasswordTooLong};
use laravel::model::{create, update};
use laravel::validation::{Rule, Rules, ValidationError};
use serde_json::{Map, Value};
use std::collections::BTreeMap;

use crate::models::User;

/// Creates the first administrator from ADMIN_EMAIL and ADMIN_PASSWORD in .env (`laravel db:seed kreft_admin`). It
/// runs only when named, so without the two keys it stops with an error. If the account exists, it becomes a verified
/// administrator and keeps its name and password, so running the seeder again changes nothing.
#[seeder]
pub async fn kreft_admin() -> laravel::Result<()> {
    let env = Env::from_process();
    let (Some(email), Some(password)) = (env.get::<String>("ADMIN_EMAIL"), env.get::<String>("ADMIN_PASSWORD")) else {
        return Err(laravel::Error::msg("set ADMIN_EMAIL and ADMIN_PASSWORD in .env first"));
    };
    // the register page saves emails in lowercase, and logging in looks them up that way
    let email = email.to_lowercase();
    check_values(&email, &password).await?;

    let mut user = User::first_or_create(
        User::email.eq(&email),
        create!(User {
            name: "Administrator",
            password: &password,
            is_admin: true,
            email_verified_at: laravel::now(),
            ..
        }),
    )
    .await?;
    // an account that was there already: only what is missing is written
    if !user.is_admin {
        update!(user { is_admin: true }).await?;
    }
    if user.email_verified_at.is_none() {
        update!(user {
            email_verified_at: laravel::now()
        })
        .await?;
    }

    Ok(())
}

/// What is wrong with the values, by the .env key to change.
type Problems = BTreeMap<String, Vec<String>>;

/// Checks the values as the register page does, so the administrator's account is one the app could have made. The
/// error has one line per .env key to change, and comes before any hashing.
async fn check_values(email: &str, password: &str) -> laravel::Result<()> {
    let mut problems = rule_problems(email, password).await?;
    // the register page gets this limit from its `Password` field type, not from Rule::password(); bcrypt would use
    // only the first 72 bytes, so hashing refuses a longer password
    if password.len() > MAX_PASSWORD_BYTES {
        problems
            .entry("ADMIN_PASSWORD".to_owned())
            .or_default()
            .push(PasswordTooLong.to_string());
    }
    if problems.is_empty() {
        return Ok(());
    }
    let lines: Vec<String> = problems
        .iter()
        .map(|(key, messages)| format!("{key} in .env: {}", messages.join(" ")))
        .collect();
    Err(laravel::Error::msg(lines.join("\n")))
}

/// What the rules of the register page find wrong with the values.
async fn rule_problems(email: &str, password: &str) -> laravel::Result<Problems> {
    let mut input = Map::new();
    input.insert("email".to_owned(), Value::from(email));
    input.insert("password".to_owned(), Value::from(password));
    let rules = Rules::new()
        .field("email", [Rule::email(), Rule::max_length(255)])
        .field("password", [Rule::password()]);
    match rules.validate(&input).await {
        Ok(()) => Ok(Problems::new()),
        Err(ValidationError::Invalid(errors)) => Ok(errors
            .errors()
            .iter()
            .map(|(field, messages)| (env_key(field).to_owned(), messages.to_vec()))
            .collect()),
        Err(other) => Err(other.into()),
    }
}

/// The .env key a checked field comes from, for the error messages.
fn env_key(field: &str) -> &str {
    match field {
        "email" => "ADMIN_EMAIL",
        "password" => "ADMIN_PASSWORD",
        // only the two fields above are checked; a new one shows its own name until it is added here
        other => other,
    }
}
