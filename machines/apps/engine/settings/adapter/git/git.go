package git

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract"
	setupcontract "github.com/jterrazz/studio-station/apps/engine/setup/contract"
)

const readBudget = 5 * time.Second

// value: the key it fills the slot settings.effect under, the one its
// package document selects it by (`builtin: git-signing`).
const key catalog.Procedure = "git-signing"

type Signing struct {
	run      local.Runner
	identity setupcontract.IdentityPrefs
}

var _ contract.Applier = (*Signing)(nil)

func NewSigning(run local.Runner, identity setupcontract.IdentityPrefs) *Signing {
	return &Signing{run: run, identity: identity}
}

func (*Signing) Kind() catalog.EffectKind { return key.Kind() }

func (s *Signing) Observe(ctx context.Context, it catalog.Setting) (settings.Observation, error) {
	now := s.values(ctx)
	o := settings.Observation{State: catalog.StateAbsent, Before: now, After: settings.Sets(it)}
	if now[0].Value == "true" {
		o.State, o.Detail = catalog.StateOK, "commit.gpgsign=true"
	}
	return o, nil
}

func (s *Signing) values(ctx context.Context) []settings.KeyValue {
	out := make([]settings.KeyValue, 0, 2)
	for _, key := range []string{"commit.gpgsign", "gpg.program"} {
		v, ok := local.Read(ctx, s.run, local.Cmd{Name: "git", Args: []string{"config", "--global", key}, Timeout: readBudget})
		if !ok {
			v = ""
		}
		out = append(out, settings.KeyValue{Key: key, Value: v})
	}
	return out
}

func (s *Signing) Apply(ctx context.Context, _ catalog.Setting, _ map[string]string, _ settings.Write) (settings.Change, error) {
	person, err := s.identity.Get()
	if err != nil {
		return settings.Change{}, err
	}
	email := person.Email()
	if email == "" {
		return settings.Change{}, errors.New("user_email is not set in the preferences")
	}
	if person.Name() == "" {
		return settings.Change{}, errors.New("user_name is not set in the preferences")
	}
	if _, ok := s.run.LookPath("gpg"); !ok {
		return settings.Change{}, errors.New("gpg is not installed: station apps install gpg")
	}
	change := settings.Change{Before: s.values(ctx)}
	if out, ok := local.Read(ctx, s.run, local.Cmd{Name: "gpg", Args: []string{"--list-secret-keys", "--keyid-format", "long", email}, Timeout: readBudget}); ok && out != "" {
		change.Steps = append(change.Steps, done("gpg key", "already exists for "+email))
	} else {
		batch := local.Command("gpg", "--batch", "--generate-key")
		batch.Stdin = "%no-protection\nKey-Type: eddsa\nKey-Curve: ed25519\nName-Real: " + person.Name() + "\nName-Email: " + email + "\nExpire-Date: 0\n%commit\n"
		if fault := local.Attach(ctx, s.run, batch); fault != nil {
			return change, fault
		}
		change.Steps = append(change.Steps, done("gpg key", "generated for "+email+" (ed25519)"))
	}
	listing, err := local.Must(ctx, s.run, local.Command("gpg", "--list-secret-keys", "--keyid-format", "long", email))
	if err != nil {
		return change, err
	}
	keyID := signingKeyID(listing)
	if keyID == "" {
		return change, errors.New("could not find the gpg key id for " + email)
	}
	for _, kv := range [][2]string{{"user.signingkey", keyID}, {"commit.gpgsign", "true"}, {"gpg.program", "gpg"}} {
		if _, err := local.Must(ctx, s.run, local.Command("git", "config", "--global", kv[0], kv[1])); err != nil {
			return change, err
		}
	}
	change.Steps = append(change.Steps, done("git", "signs every commit with "+keyID))
	if err := local.Attach(ctx, s.run, local.Command("gpg", "--armor", "--export", email)); err != nil {
		return change, err
	}
	change.Steps = append(change.Steps, settings.ChangeStep{Label: "public key", State: catalog.StateAbsent, Detail: "printed above: add it at " + catalog.GitHubGPGKeys})
	change.After = s.values(ctx)
	return change, nil
}

func (*Signing) Undo(context.Context, catalog.Setting) (settings.Change, error) {
	return settings.Change{}, contract.ErrNoUndo
}

func signingKeyID(listing string) string {
	for _, line := range strings.Split(listing, "\n") {
		if !strings.Contains(line, "ed25519/") && !strings.Contains(line, "rsa") {
			continue
		}
		if _, after, ok := strings.Cut(line, "/"); ok {
			if fields := strings.Fields(after); len(fields) > 0 {
				return fields[0]
			}
		}
	}
	return ""
}

func done(label, detail string) settings.ChangeStep {
	return settings.ChangeStep{Label: label, State: catalog.StateOK, Detail: detail}
}
