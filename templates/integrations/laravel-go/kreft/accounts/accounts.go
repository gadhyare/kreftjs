// Package accounts gives a Laravel for Go app the pages of Laravel's starter kits, as .kreft pages: log in,
// register, log out, forgot and reset password, email verification, a dashboard and a profile page.
// `kreft init laravel --auth` installed it, added Routes to routes/web.go, and put the pages in public/kreft/auth/.
// It is yours to change.
//
// After a login, a registration, a logout or a password reset the session gets a new ID and CSRF token, so those
// answers load the next page in full (kreft.Location) instead of swapping it: the page then has the new token.
package accounts

import (
	"errors"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/middleware"
	"go.laravel.com/model"
	"go.laravel.com/rate"
	"go.laravel.com/routing"
	"go.laravel.com/urls"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/kreft"
	"app/models"
)

// Routes adds the account pages. The names are the ones Laravel looks for: login, dashboard, password.reset,
// verification.notice and verification.verify.
func Routes(route *routing.Router) {
	route.Middleware(auth.RedirectIfAuthenticated{}).Group(func(route *routing.Router) {
		route.Get("/login", ShowLogin).Name("login")
		route.Post("/login", Login)
		route.Get("/register", ShowRegister).Name("register")
		route.Post("/register", Register)
		route.Get("/forgot-password", ShowForgotPassword).Name("password.request")
		route.Post("/forgot-password", SendResetLink).Name("password.email")
		route.Get("/reset-password/{token}", ShowResetPassword).Name("password.reset")
		route.Post("/reset-password", ResetPassword).Name("password.store")
	})

	route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
		route.Post("/logout", Logout).Name("logout")
		route.Get("/email/verify", VerificationNotice).Name("verification.notice")
		route.Post("/email/verification-notification", ResendVerification).Name("verification.send").
			Middleware(middleware.ThrottlePerMinute(6).WithBucket("verification-resend"))
		route.Get("/email/verify/{id}/{hash}", Verify).Name("verification.verify").
			Middleware(middleware.ThrottlePerMinute(6).WithBucket("verification-verify"))
		route.Get("/dashboard", Dashboard).Name("dashboard")
		route.Get("/profile", EditProfile).Name("profile.edit")
		route.Patch("/profile", UpdateProfile).Name("profile.update")
		route.Put("/password", UpdatePassword).Name("password.update")
		route.Delete("/profile", DeleteAccount).Name("profile.destroy")
	})
}

// intendedOr is the page a guest tried to open before logging in (Laravel keeps it in the session), or fallback.
func intendedOr(r *web.Request, fallback string) string {
	if intended, ok := r.Session().Pull[string]("url.intended"); ok && intended != "" {
		return intended
	}
	return fallback
}

/* ---------- logging in ---------- */

type LoginForm struct {
	Email    string `json:"email" transform:"lowercase"`
	Password string `json:"password"`
	Remember bool   `json:"remember"`
}

func (f *LoginForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Email, rule.Required, rule.Email),
		rule.Field(&f.Password, rule.Required),
	)
}

func ShowLogin(r *web.Request) *web.Response {
	return kreft.Page("auth/Login").Title("Sign in").Render(r)
}

// Login allows five wrong passwords a minute for an email from one address, then asks to wait.
func Login(r *web.Request) *web.Response {
	form, err := r.Validate[LoginForm]()
	if err != nil {
		return web.Fail(err)
	}
	limit := rate.PerMinute(5)
	key := "login:" + strings.ToLower(form.Email) + "|" + r.IP()
	if _, err := rate.Check(r, key, limit); err != nil {
		if tooMany, ok := errors.AsType[*rate.TooManyAttemptsError](err); ok {
			return web.Fail(tooMany.On("email", "Too many login attempts. Please try again in a minute."))
		}
		return web.Fail(err)
	}
	if err := auth.Attempt(r, form.Email, form.Password, form.Remember); err != nil {
		_ = rate.Hit(r, key, limit)
		return web.Fail(err)
	}
	_ = rate.Clear(r, key)
	return kreft.Location(r, intendedOr(r, "/dashboard"))
}

func Logout(r *web.Request) *web.Response {
	if err := auth.Logout(r); err != nil {
		return web.Fail(err)
	}
	return kreft.Location(r, "/")
}

/* ---------- registering ---------- */

type RegisterForm struct {
	Name     string `json:"name"`
	Email    string `json:"email" transform:"lowercase"`
	Password string `json:"password"`
}

func (f *RegisterForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(255)),
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(255), model.Unique[models.User]()),
		rule.Field(&f.Password, rule.Required, rule.Min(8), hash.Password, rule.Confirmed),
	)
}

func ShowRegister(r *web.Request) *web.Response {
	return kreft.Page("auth/Register").Title("Register").Render(r)
}

// Register makes the account, logs it in and sends the email verification link.
func Register(r *web.Request) *web.Response {
	form, err := r.Validate[RegisterForm]()
	if err != nil {
		return web.Fail(err)
	}
	hashed, err := hash.Make(r, form.Password)
	if err != nil {
		return web.Fail(err)
	}
	user := models.User{Name: form.Name, Email: form.Email, Password: hashed}
	if err := model.Create(r, &user); err != nil {
		return web.Fail(err)
	}
	if err := auth.Login(r, &user, false); err != nil {
		return web.Fail(err)
	}
	if err := auth.SendVerificationLink(r, &user); err != nil {
		return web.Fail(err)
	}
	return kreft.Location(r, "/dashboard")
}

/* ---------- forgotten passwords ---------- */

type ForgotPasswordForm struct {
	Email string `json:"email" transform:"lowercase"`
}

func (f *ForgotPasswordForm) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Email, rule.Required, rule.Email))
}

func ShowForgotPassword(r *web.Request) *web.Response {
	return kreft.Page("auth/ForgotPassword").Title("Forgot password").Render(r)
}

// SendResetLink answers the same whether the email has an account or not, so the form does not tell who is a user.
func SendResetLink(r *web.Request) *web.Response {
	form, err := r.Validate[ForgotPasswordForm]()
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.SendResetLink[models.User](r, form.Email); err != nil {
		return web.Fail(err)
	}
	return web.Back().With("status", "If that email has an account, we've sent it a link to reset the password.")
}

type ResetPasswordForm struct {
	Token    string `json:"token"`
	Email    string `json:"email" transform:"lowercase"`
	Password string `json:"password"`
}

func (f *ResetPasswordForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Token, rule.Required),
		rule.Field(&f.Email, rule.Required, rule.Email),
		rule.Field(&f.Password, rule.Required, rule.Min(8), hash.Password, rule.Confirmed),
	)
}

func ShowResetPassword(r *web.Request) *web.Response {
	return kreft.Page("auth/ResetPassword").
		Title("Reset password").
		Prop("token", r.PathValue("token")).
		Prop("email", r.URL.Query().Get("email")).
		Render(r)
}

func ResetPassword(r *web.Request) *web.Response {
	form, err := r.Validate[ResetPasswordForm]()
	if err != nil {
		return web.Fail(err)
	}
	if _, err := auth.ResetPassword[models.User](r, form.Email, form.Token, form.Password); err != nil {
		return web.Fail(err)
	}
	return kreft.Location(r, "/login").With("status", "Your password has been reset. Log in with the new one.")
}

/* ---------- email verification ---------- */

func VerificationNotice(r *web.Request) *web.Response {
	user := r.User[models.User]()
	if user.EmailVerifiedAt != nil {
		return kreft.Location(r, intendedOr(r, "/dashboard"))
	}
	return kreft.Page("auth/VerifyEmail").Title("Verify your email").Prop("email", user.Email).Render(r)
}

func ResendVerification(r *web.Request) *web.Response {
	user := r.User[models.User]()
	if user.EmailVerifiedAt != nil {
		return kreft.Location(r, "/dashboard")
	}
	if err := auth.SendVerificationLink(r, user); err != nil {
		return web.Fail(err)
	}
	return web.Back().With("status", "We've sent you a new verification link.")
}

// Verify is the link in the email. An old or changed link goes back to the notice page, which can send a new one.
func Verify(r *web.Request) *web.Response {
	_, err := auth.VerifyEmail[models.User](r)
	switch {
	case errors.Is(err, urls.ErrExpired), errors.Is(err, urls.ErrInvalidSignature), errors.Is(err, auth.ErrInvalidVerificationLink):
		return web.RedirectRoute("verification.notice").
			With("error", "That verification link has expired or is not valid. Ask for a new one below.")
	case err != nil:
		return web.Fail(err)
	}
	return web.Redirect(intendedOr(r, "/dashboard")).With("success", "Your email is verified.")
}

/* ---------- dashboard and profile ---------- */

// account is what the pages get of the signed-in user: never the password hash or the remember token.
// is_admin shows the Admin link; `kreft init laravel --auth --admin` makes it read user.IsAdmin.
func account(user *models.User) map[string]any {
	return map[string]any{
		"id":       user.ID,
		"name":     user.Name,
		"email":    user.Email,
		"verified": user.EmailVerifiedAt != nil,
		"is_admin": false, // kreft:is-admin
	}
}

func Dashboard(r *web.Request) *web.Response {
	return kreft.Page("auth/Dashboard").Title("Dashboard").Prop("user", account(r.User[models.User]())).Render(r)
}

func EditProfile(r *web.Request) *web.Response {
	return kreft.Page("auth/Profile").Title("Profile").Prop("user", account(r.User[models.User]())).Render(r)
}

type ProfileForm struct {
	Name  string `json:"name"`
	Email string `json:"email" transform:"lowercase"`
}

// Rules lets the user keep their own email: the unique check skips their row.
func (f *ProfileForm) Rules(r *web.Request) (validation.Rules, error) {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(255)),
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(255), model.Unique[models.User]().Ignore(r.User[models.User]())),
	), nil
}

// UpdateProfile saves the name and email. A new email must be verified again.
func UpdateProfile(r *web.Request) *web.Response {
	form, err := r.Validate[ProfileForm]()
	if err != nil {
		return web.Fail(err)
	}
	user := r.User[models.User]()
	changes := db.Values{"name": form.Name, "email": form.Email}
	emailChanged := form.Email != user.Email
	if emailChanged {
		changes["email_verified_at"] = nil
	}
	if err := model.Update(r, user, changes); err != nil {
		return web.Fail(err)
	}
	if emailChanged {
		if err := auth.SendVerificationLink(r, user); err != nil {
			return web.Fail(err)
		}
	}
	return web.Back().With("success", "Profile saved.")
}

type PasswordForm struct {
	CurrentPassword string `json:"current_password"`
	Password        string `json:"password"`
}

func (f *PasswordForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.CurrentPassword, rule.Required, auth.CurrentPassword),
		rule.Field(&f.Password, rule.Required, rule.Min(8), hash.Password, rule.Confirmed),
	)
}

// UpdatePassword keeps this device logged in and logs out every other one.
func UpdatePassword(r *web.Request) *web.Response {
	form, err := r.Validate[PasswordForm]()
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.UpdatePassword(r, form.Password); err != nil {
		return web.Fail(err)
	}
	return web.Back().With("success", "Password changed.")
}

type DeleteAccountForm struct {
	Password string `json:"password"`
}

func (f *DeleteAccountForm) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Password, rule.Required, auth.CurrentPassword))
}

// DeleteAccount asks for the password, logs out and deletes the account.
func DeleteAccount(r *web.Request) *web.Response {
	if _, err := r.Validate[DeleteAccountForm](); err != nil {
		return web.Fail(err)
	}
	user := r.User[models.User]()
	if err := auth.Logout(r); err != nil {
		return web.Fail(err)
	}
	if err := model.Delete(r, user); err != nil {
		return web.Fail(err)
	}
	return kreft.Location(r, "/")
}
