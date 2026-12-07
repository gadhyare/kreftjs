//! Lets a user open the admin area (`laravel kreft:admin you@example.com` sets it).
//! Added by `kreft init laravel --auth`.

use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table.boolean("is_admin").default(false);
        })
        .await
}
