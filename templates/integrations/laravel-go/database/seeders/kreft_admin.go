package seeders

import (
	"context"
	"errors"
	"os"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/models"
)

// admin creates the first administrator from ADMIN_EMAIL and ADMIN_PASSWORD in .env (laravel db:seed admin). If that
// account already exists, it becomes an administrator again with that password, so the seeder can run more than once.
// The account is verified, so it can open /admin at once.
func admin(ctx context.Context) error {
	email, password := os.Getenv("ADMIN_EMAIL"), os.Getenv("ADMIN_PASSWORD")
	if email == "" || password == "" {
		return errors.New("set ADMIN_EMAIL and ADMIN_PASSWORD in .env first")
	}
	hashed, err := hash.Make(ctx, password)
	if err != nil {
		return err
	}
	_, _, err = model.UpdateOrCreate[models.User](ctx,
		db.Values{"email": email},
		db.Values{"name": "Administrator", "password": hashed, "is_admin": true, "email_verified_at": date.Now(ctx)},
	)

	return err
}
