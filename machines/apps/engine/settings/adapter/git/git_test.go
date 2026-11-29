package git_test

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/git"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract/contracttest"
	setupcontract "github.com/jterrazz/studio-station/apps/engine/setup/contract"
)

type prefs map[string]string

func (p prefs) Read(group string, v any) error {
	if text, ok := v.(*string); ok {
		if kept, has := p[group]; has {
			*text = kept
		}
	}
	return nil
}

func (prefs) Write(string, any) error { return nil }

// value: a machine's git configuration and its gpg keyring, as the two
// programs answer for them.
type machine struct {
	config map[string]string
	keys   bool
}

func (m *machine) play(c local.Cmd) (local.Output, error) {
	switch {
	case c.Name == "git" && len(c.Args) == 3:
		value, ok := m.config[c.Args[2]]
		if !ok {
			return local.Output{ExitCode: 1}, nil
		}
		return local.Output{Stdout: value + "\n"}, nil
	case c.Name == "git" && len(c.Args) == 4:
		m.config[c.Args[2]] = c.Args[3]
	case c.Name == "gpg" && c.Args[0] == "--list-secret-keys":
		if !m.keys {
			return local.Output{ExitCode: 2}, nil
		}
		return local.Output{Stdout: "sec   ed25519/3AA5C34371567BD2 2026-01-01 [SC]\n"}, nil
	case c.Name == "gpg" && c.Args[0] == "--batch":
		m.keys = true
	}
	return local.Output{}, nil
}

func signing(m *machine) *git.Signing {
	who := setupcontract.Identity(prefs{setupcontract.GroupUserEmail: "you@example.com", setupcontract.GroupUserName: "You"})
	return git.NewSigning(local.Played(m.play, "git", "gpg"), who)
}

// value: the package of the built-in catalogue whose effect selects the
// Applier, found by its key.
func pkg(t *testing.T, key catalog.EffectKind) catalog.Setting {
	t.Helper()
	c, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}
	for _, it := range c.Settings {
		if it.Effect != nil && it.Effect.Kind() == key {
			return it
		}
	}
	t.Fatalf("no package of the catalogue selects %q", key)
	return catalog.Setting{}
}

func TestSigningApplier(t *testing.T) {
	contracttest.Applier(t, func(t *testing.T) contracttest.Opened {
		a := signing(&machine{config: map[string]string{}})
		return contracttest.Opened{Applier: a, Package: pkg(t, a.Kind())}
	})
}

func TestAFirstApplyMakesTheKeyGitThenSignsWith(t *testing.T) {
	m := &machine{config: map[string]string{}}
	a := signing(m)

	if _, err := a.Apply(t.Context(), pkg(t, a.Kind()), nil, settings.Write{}); err != nil {
		t.Fatal(err)
	}

	if !m.keys || m.config["user.signingkey"] != "3AA5C34371567BD2" || m.config["commit.gpgsign"] != "true" || m.config["gpg.program"] != "gpg" {
		t.Fatalf("keys made %v, git config %v; want the key made and git signing with it", m.keys, m.config)
	}
}
