package seeders

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"strings"

	"go.laravel.com/config"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"

	"app/models"
)

// adminValues are ADMIN_EMAIL and ADMIN_PASSWORD from .env, in a struct so the register page's rules can check them.
type adminValues struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// adminEnvKeys names the .env key of each field, for the error messages.
var adminEnvKeys = map[string]string{"email": "ADMIN_EMAIL", "password": "ADMIN_PASSWORD"}

// adminEnvKey is the .env key a checked field comes from. Only the two fields above are checked; a new one shows its
// own name until it is added to adminEnvKeys.
func adminEnvKey(field string) string {
	if key, ok := adminEnvKeys[field]; ok {
		return key
	}

	return field
}

// kreftAdmin creates the first administrator from ADMIN_EMAIL and ADMIN_PASSWORD in .env, when you run
// `laravel db:seed kreft_admin`. It is in All, so a plain db:seed, migrate:fresh --seed and a test's Seed() run it too:
// without the two keys it only logs a warning, so they keep working. If the account exists, it becomes a verified
// administrator and keeps its name and password, so running the seeder again changes nothing.
func kreftAdmin(ctx context.Context) error {
	// os.Getenv is the source because `go test` does not load .env; Lookup trims and unquotes the values as the
	// framework does with .env, and treats an empty or null value as unset.
	env := config.NewEnv(map[string]string{
		"ADMIN_EMAIL":    os.Getenv("ADMIN_EMAIL"),
		"ADMIN_PASSWORD": os.Getenv("ADMIN_PASSWORD"),
	})
	email, hasEmail := env.Lookup("ADMIN_EMAIL")
	password, hasPassword := env.Lookup("ADMIN_PASSWORD")
	if !hasEmail || !hasPassword {
		slog.WarnContext(ctx, "kreft_admin: ADMIN_EMAIL and ADMIN_PASSWORD are not set, so no administrator was made")
		return nil
	}
	// the register page saves emails in lowercase, and logging in looks them up that way
	email = strings.ToLower(email)
	values := adminValues{Email: email, Password: password}
	if err := checkAdminValues(ctx, &values); err != nil {
		return err
	}
	hashed, err := hash.Make(ctx, values.Password)
	if err != nil {
		return err
	}
	user, created, err := model.FirstOrCreate[models.User](ctx,
		db.Values{"email": values.Email},
		db.Values{"name": "Administrator", "password": hashed, "is_admin": true, "email_verified_at": date.Now(ctx)},
	)
	if err != nil || created {
		return err
	}

	return makeVerifiedAdmin(ctx, &user)
}

// checkAdminValues checks the values with the rules of the register page, so the administrator's account is one the
// app could have made. The error names the .env key to change.
func checkAdminValues(ctx context.Context, values *adminValues) error {
	failed, err := validation.Validate(ctx, values,
		rule.Field(&values.Email, rule.Email, rule.Max(255)),
		rule.Field(&values.Password, rule.Min(8), hash.Password),
	)
	if err != nil {
		return err
	}
	var problems []string
	for field, messages := range failed.All() {
		problems = append(problems, adminEnvKey(field)+" in .env: "+strings.Join(messages, " "))
	}
	if len(problems) == 0 {
		return nil
	}

	return errors.New(strings.Join(problems, "\n"))
}

// makeVerifiedAdmin lets an existing account open /admin at once. Only what is missing is written: its name and
// password stay as the user set them.
func makeVerifiedAdmin(ctx context.Context, user *models.User) error {
	changes := db.Values{}
	if !user.IsAdmin {
		changes["is_admin"] = true
	}
	if user.EmailVerifiedAt == nil {
		changes["email_verified_at"] = date.Now(ctx)
	}
	if len(changes) == 0 {
		return nil
	}

	return model.Update(ctx, user, changes)
}
