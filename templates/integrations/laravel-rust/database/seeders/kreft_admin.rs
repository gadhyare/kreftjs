use laravel::config::Env;
use laravel::db::seeder;
use laravel::model::create;

use crate::models::User;

/// Creates the first administrator from ADMIN_EMAIL and ADMIN_PASSWORD in .env (`laravel db:seed admin`). If that
/// account already exists, it becomes an administrator again with that password, so the seeder can run more than once.
/// The account is verified, so it can open /admin at once.
#[seeder]
pub async fn admin() -> laravel::Result<()> {
    let env = Env::from_process();
    let (Some(email), Some(password)) = (env.get::<String>("ADMIN_EMAIL"), env.get::<String>("ADMIN_PASSWORD")) else {
        return Err(laravel::Error::msg("set ADMIN_EMAIL and ADMIN_PASSWORD in .env first"));
    };

    User::update_or_create(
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

    Ok(())
}
