package migrations

import (
	"context"

	"go.laravel.com/schema"
)

// addIsAdminToUsersTable lets a user open the admin area (`laravel kreft:admin you@example.com` sets it).
// Added by `kreft init laravel --auth`.
func addIsAdminToUsersTable(ctx context.Context) error {
	return schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.Boolean("is_admin").Default(false)
	})
}
