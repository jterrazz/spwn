package contract_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
)

// value: preferences as a file holds them, one JSON document per group.
type file map[string]string

func (f file) Read(group string, v any) error {
	if raw, ok := f[group]; ok {
		return json.Unmarshal([]byte(raw), v)
	}
	return nil
}

func (f file) Write(group string, v any) error {
	raw, err := json.Marshal(v)
	f[group] = string(raw)
	return err
}

func TestFollowingASourceKeepsTheBoundMachinefileAndForgettingItToo(t *testing.T) {
	prefs := file{contract.GroupSource: `{"name": "macbook-pro", "bound_at": "2026-11-10T09:12:00Z"}`}
	s := contract.NewSourcePrefs(prefs)
	src := contract.SharedSource{Name: "studio", URL: "https://example.com/studio.git", Path: "infra"}
	if err := s.Follow(src); err != nil {
		t.Fatal(err)
	}
	got, ok, err := s.Get()
	bound, _ := s.Bound()
	at, _ := s.BoundAt()
	if err != nil || !ok || got != src || bound != "macbook-pro" || at.IsZero() {
		t.Errorf("after a follow: source %+v (%v, %v), bound %q at %v; want the source whole and the binding kept", got, ok, err, bound, at)
	}
	if gone := s.Forget(); gone != nil {
		t.Fatal(gone)
	}
	_, ok, err = s.Get()
	bound, _ = s.Bound()
	at, _ = s.BoundAt()
	if err != nil || ok || bound != "macbook-pro" || at.IsZero() {
		t.Errorf("after a forget: a source %v (%v), bound %q at %v; want no source and the binding kept", ok, err, bound, at)
	}
}

func TestASourceIsRegisteredOnlyAsItCanBeRead(t *testing.T) {
	good := contract.SharedSource{Name: "studio", URL: "https://example.com/studio.git"}
	for name, c := range map[string]struct {
		change func(*contract.SharedSource)
		says   string
	}{
		"https":                         {func(*contract.SharedSource) {}, ""},
		"a login address":               {func(s *contract.SharedSource) { s.URL = "ssh://git@example.com/studio.git" }, ""},
		"its short form":                {func(s *contract.SharedSource) { s.URL = "git@example.com:jane/studio.git" }, ""},
		"a folder":                      {func(s *contract.SharedSource) { s.Path = "infra/machines" }, ""},
		"a name of a path":              {func(s *contract.SharedSource) { s.Name = "../escape" }, "is no name"},
		"a command for a url":           {func(s *contract.SharedSource) { s.URL = "ext::sh -c id" }, "is no url Machines clones"},
		"a flag for a url":              {func(s *contract.SharedSource) { s.URL = "--upload-pack=touch" }, "is no url Machines clones"},
		"a folder of the Mac":           {func(s *contract.SharedSource) { s.URL = "file:///Users/jane/studio" }, "is no url Machines clones"},
		"a token in https":              {func(s *contract.SharedSource) { s.URL = "https://jane:hunter2@example.com/studio.git" }, "carries a sign-in"},
		"a name in https":               {func(s *contract.SharedSource) { s.URL = "https://hunter2@example.com/studio.git" }, "carries a sign-in"},
		"a password in a login address": {func(s *contract.SharedSource) { s.URL = "ssh://git:hunter2@example.com/studio.git" }, "carries a sign-in"},
		"a token in a query":            {func(s *contract.SharedSource) { s.URL = "https://example.com/studio.git?access_token=hunter2" }, "carries a query or a fragment"},
		"a token in a fragment":         {func(s *contract.SharedSource) { s.URL = "https://example.com/studio.git#hunter2" }, "carries a query or a fragment"},
		"a query in the short form":     {func(s *contract.SharedSource) { s.URL = "git@example.com:jane/studio.git?key=hunter2" }, "carries a query or a fragment"},
		"a folder that climbs":          {func(s *contract.SharedSource) { s.Path = "../infra" }, "is no folder of the repository"},
		"an absolute folder":            {func(s *contract.SharedSource) { s.Path = "/infra" }, "is no folder of the repository"},
	} {
		src := good
		c.change(&src)
		err := src.Check()
		switch {
		case c.says == "" && err != nil:
			t.Errorf("%s: refused, %v", name, err)
		case c.says != "" && (err == nil || !strings.Contains(err.Error(), c.says)):
			t.Errorf("%s: %v; want a refusal saying %q", name, err, c.says)
		case err != nil && strings.Contains(err.Error(), "hunter2"):
			t.Errorf("%s: the refusal repeats the secret: %v", name, err)
		}
	}
}

func TestAnOlderSourceThatNamesACommitIsReadByItsNameAndURL(t *testing.T) {
	prefs := file{contract.GroupSource: `{"source": {"name": "studio", "url": "https://example.com/studio.git", "commit": "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d"}}`}
	src, ok, err := contract.NewSourcePrefs(prefs).Get()
	if err != nil || !ok {
		t.Fatalf("read %v, %v", ok, err)
	}
	if src != (contract.SharedSource{Name: "studio", URL: "https://example.com/studio.git"}) {
		t.Errorf("read %+v", src)
	}
}
