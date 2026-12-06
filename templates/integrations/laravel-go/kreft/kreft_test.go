package kreft

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"
)

func TestAPageNameBecomesAFileInPublicKreft(t *testing.T) {
	cases := map[string]string{
		"Users":             "/kreft/Users.kreft",
		`admin\Users`:       "/kreft/admin/Users.kreft",
		"admin/Users.kreft": "/admin/Users.kreft",
	}
	for name, want := range cases {
		got, err := pageSrc(name)
		if err != nil || got != want {
			t.Errorf("pageSrc(%q) = %q, %v; want %q", name, got, err, want)
		}
	}
}

func TestAPageNameThatLeavesPublicIsRefused(t *testing.T) {
	for _, name := range []string{"../secret", "javascript:alert(1)", "https://evil.test/x.kreft"} {
		if _, err := pageSrc(name); err == nil {
			t.Errorf("pageSrc(%q) was allowed", name)
		}
	}
}

func TestPropsWrittenIntoHTMLCannotEndTheScriptElement(t *testing.T) {
	text, err := jsonForHTML(map[string]any{"bio": "</script><b>hi</b>"})
	if err != nil {
		t.Fatal(err)
	}
	if strings.ContainsAny(string(text), "<>") {
		t.Fatalf("the JSON holds < or >: %s", text)
	}
	var back map[string]string
	if err := json.Unmarshal([]byte(text), &back); err != nil || back["bio"] != "</script><b>hi</b>" {
		t.Fatalf("the JSON does not read back: %s (%v)", text, err)
	}
}

func TestLocationAcceptsPathsAndWebURLsOnly(t *testing.T) {
	if got, err := safeLocation("https://example.com\r\n"); err != nil || got != "https://example.com" {
		t.Errorf("got %q, %v", got, err)
	}
	if _, err := safeLocation("/files/1"); err != nil {
		t.Error(err)
	}
	if _, err := safeLocation("javascript:alert(1)"); err == nil {
		t.Error("javascript: was allowed")
	}
}

func TestAPartialReloadSendsOnlyTheListedProps(t *testing.T) {
	only := visit{isKreft: true, only: propKeys("users, stats")}
	if !only.sends("users") || !only.sends("stats") || only.sends("flash") {
		t.Error("only does not filter the props")
	}
	except := visit{isKreft: true, except: propKeys("stats")}
	if !except.sends("users") || except.sends("stats") {
		t.Error("except does not filter the props")
	}
}

func TestDeferredAndLazyPropsLoadOnlyWhenSent(t *testing.T) {
	loads := 0
	load := func() (any, error) { loads++; return "loaded", nil }
	props := []prop{{key: "stats", kind: deferred, load: load}, {key: "logs", kind: lazy, load: load}}

	first, _ := resolve(props, visit{isKreft: true})
	if loads != 0 || !slices.Equal(first.deferred, []string{"stats"}) || first.props["stats"] != nil {
		t.Fatalf("a first visit loaded a prop or missed the deferred one: %+v, %d loads", first, loads)
	}
	if _, sent := first.props["logs"]; sent {
		t.Fatal("a lazy prop was sent without being asked for")
	}

	partial, _ := resolve(props, visit{isKreft: true, only: []string{"stats", "logs"}})
	if loads != 2 || partial.props["stats"] != "loaded" || partial.props["logs"] != "loaded" {
		t.Fatalf("a partial reload did not load the props it named: %+v", partial)
	}
}

func TestRouteParametersAreWrittenTheWayTheBridgeReadsThem(t *testing.T) {
	got := routeParameter.ReplaceAllString("/posts/{post:slug}/files/{path...}/{page?}", "{$1$2}")
	if want := "/posts/{post}/files/{path}/{page?}"; got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}
