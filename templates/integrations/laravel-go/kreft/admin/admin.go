// Package admin is the admin area `kreft init laravel --auth` adds when you ask for it: an overview with counts and
// the newest users, and a user list where an admin searches, makes or removes admins, verifies and deletes users.
// Only users whose is_admin column is true get in; the first one is made with
//
//	laravel kreft:admin you@example.com
//
// The pages are in public/kreft/admin/. It is yours to change.
package admin

import (
	"context"
	"errors"
	"flag"
	"net/http"
	"strings"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/console"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/kreft"
	"app/models"
)

// Routes adds /admin and /admin/users, for admins only.
func Routes(route *routing.Router) {
	route.Middleware(auth.Authenticate{}, OnlyAdmins{}).Group(func(route *routing.Router) {
		route.Get("/admin", Overview).Name("admin.dashboard")
		route.Get("/admin/users", Users).Name("admin.users")
		route.Patch("/admin/users/{user}", UpdateUser).Name("admin.users.update")
		route.Delete("/admin/users/{user}", DeleteUser).Name("admin.users.destroy")
	})
}

// OnlyAdmins answers 403 to a signed-in user who is not an admin. Put it after auth.Authenticate.
type OnlyAdmins struct{}

func (OnlyAdmins) Handle(r *web.Request, next web.Next) *web.Response {
	if user := r.User[models.User](); user == nil || !user.IsAdmin {
		return web.Abort(http.StatusForbidden)
	}
	return next(r)
}

// row is what the admin pages show of a user: never the password hash or the remember token.
type row struct {
	ID        int64     `json:"id"`
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	Verified  bool      `json:"verified"`
	IsAdmin   bool      `json:"is_admin"`
	CreatedAt time.Time `json:"created_at"`
}

// signedIn is what the sidebar shows of the admin who is looking.
func signedIn(r *web.Request) map[string]any {
	me := r.User[models.User]()
	return map[string]any{"name": me.Name, "email": me.Email, "is_admin": true}
}

func toRow(user models.User) row {
	return row{ID: user.ID, Name: user.Name, Email: user.Email, Verified: user.EmailVerifiedAt != nil, IsAdmin: user.IsAdmin, CreatedAt: user.CreatedAt}
}

// Overview counts the users and lists the newest five. The counts are deferred: the page shows first.
func Overview(r *web.Request) *web.Response {
	return kreft.Page("admin/Overview").
		Title("Admin").
		Prop("user", signedIn(r)).
		Defer("stats", func() (any, error) { return stats(r) }).
		Defer("latest", func() (any, error) {
			users, err := model.Query[models.User]().OrderByDesc("id").Limit(5).Get(r)
			rows := make([]row, 0, len(users))
			for _, user := range users {
				rows = append(rows, toRow(user))
			}
			return rows, err
		}).
		Render(r)
}

func stats(r *web.Request) (map[string]int, error) {
	weekAgo := date.Now(r).AddDate(0, 0, -7)
	counts := map[string]*model.Builder[models.User]{
		"users":      model.Query[models.User](),
		"admins":     model.Query[models.User]().WhereEq("is_admin", true),
		"unverified": model.Query[models.User]().WhereNull("email_verified_at"),
		"new_week":   model.Query[models.User]().WhereGe("created_at", weekAgo),
	}
	result := map[string]int{}
	for key, query := range counts {
		count, err := query.Count(r)
		if err != nil {
			return nil, err
		}
		result[key] = count
	}
	return result, nil
}

// Users lists the users, 20 a page, newest first; ?search= matches the name or the email.
func Users(r *web.Request) *web.Response {
	search := r.URL.Query().Get("search")
	query := model.Query[models.User]().OrderByDesc("id")
	if search != "" {
		query = query.WhereGroup(func(q *model.Builder[models.User]) *model.Builder[models.User] {
			return q.WhereLike("name", "%"+search+"%", false).OrWhereLike("email", "%"+search+"%", false)
		})
	}
	users, err := query.Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}
	return kreft.Page("admin/Users").
		Title("Users · Admin").
		Prop("user", signedIn(r)).
		Prop("users", users.Map(toRow)).
		Prop("search", search).
		Prop("me", r.User[models.User]().ID).
		Render(r)
}

type UserChange struct {
	IsAdmin  *bool `json:"is_admin"`
	Verified *bool `json:"verified"`
}

func (f *UserChange) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.IsAdmin), rule.Field(&f.Verified))
}

// UpdateUser makes a user an admin or not, and marks the email verified or not. An admin cannot remove their own
// admin rights, so the app is never left without one by mistake.
func UpdateUser(r *web.Request) *web.Response {
	form, err := r.Validate[UserChange]()
	if err != nil {
		return web.Fail(err)
	}
	user, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	changes := db.Values{}
	if form.IsAdmin != nil {
		if !*form.IsAdmin && user.ID == r.User[models.User]().ID {
			return web.Invalid("is_admin", "You cannot remove your own admin rights.")
		}
		changes["is_admin"] = *form.IsAdmin
	}
	if form.Verified != nil {
		if *form.Verified {
			changes["email_verified_at"] = date.Now(r)
		} else {
			changes["email_verified_at"] = nil
		}
	}
	if err := model.Update(r, &user, changes); err != nil {
		return web.Fail(err)
	}
	return web.Back().With("success", "Saved.")
}

// DeleteUser deletes another user. To delete your own account, use the profile page.
func DeleteUser(r *web.Request) *web.Response {
	user, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	if user.ID == r.User[models.User]().ID {
		return web.Invalid("user", "Delete your own account from your profile page.")
	}
	if err := model.Delete(r, &user); err != nil {
		return web.Fail(err)
	}
	return web.Back().With("success", user.Email+" was deleted.")
}

// MakeAdmin is the command that gives a user admin rights (or takes them away with --remove):
//
//	laravel kreft:admin you@example.com
type MakeAdmin struct {
	remove bool
}

func (*MakeAdmin) Name() string { return "kreft:admin" }
func (*MakeAdmin) Description() string {
	return "Let a user open the admin area (--remove takes it away)"
}

func (m *MakeAdmin) Flags(flags *flag.FlagSet) {
	flags.BoolVar(&m.remove, "remove", false, "Take admin rights away instead")
}

func (*MakeAdmin) Arguments() []laravel.Argument {
	return []laravel.Argument{{Name: "email", Description: "The email address of the user", Required: true}}
}

func (m *MakeAdmin) Run(ctx context.Context, c *console.Console) error {
	// the register page saves emails in lowercase, so Jane@Example.com is found as jane@example.com
	email := strings.ToLower(c.Args[0])
	user, err := model.Query[models.User]().WhereEq("email", email).First(ctx)
	if _, missing := errors.AsType[*db.NotFoundError](err); missing {
		return errors.New("no user has the email " + email + ": register first, then run this again")
	}
	if err != nil {
		return err
	}
	if err := model.Update(ctx, &user, db.Values{"is_admin": !m.remove}); err != nil {
		return err
	}
	if m.remove {
		c.Successf("%s can no longer open /admin.", email)
	} else {
		c.Successf("%s can now open /admin.", email)
	}
	return nil
}
