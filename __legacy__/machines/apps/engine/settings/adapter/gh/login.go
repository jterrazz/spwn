package gh

import (
	"context"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

const readBudget = 5 * time.Second

type Read func(ctx context.Context, c local.Cmd) (local.Output, error)

type Login struct {
	run  local.Runner
	read Read
}

var _ contract.Applier = (*Login)(nil)

func NewLogin(run local.Runner, read Read) *Login {
	if read == nil {
		read = run.Output
	}
	return &Login{run: run, read: read}
}

func (*Login) Kind() catalog.EffectKind { return catalog.ProcGitHubLogin.Kind() }

func (l *Login) Observe(ctx context.Context, it catalog.Setting) (settings.Observation, error) {
	o := settings.Observation{State: catalog.StateAbsent, Before: []settings.KeyValue{{Key: "gh", Value: "logged out"}}, After: settings.Sets(it)}
	if out, err := l.read(ctx, local.Cmd{Name: "gh", Args: []string{"auth", "status"}, Timeout: readBudget}); err == nil && out.ExitCode == 0 {
		o.State, o.Detail, o.Before = catalog.StateOK, "authenticated", o.After
	}
	return o, nil
}

func (l *Login) Apply(ctx context.Context, _ catalog.Setting, _ map[string]string, _ settings.Write) (settings.Change, error) {
	if err := local.Attach(ctx, l.run, local.Command("gh", "auth", "login", "--hostname", catalog.GitHubDomain, "--git-protocol=ssh", "--web", "--skip-ssh-key")); err != nil {
		return settings.Change{}, err
	}
	return settings.Change{Steps: []settings.ChangeStep{{Label: "gh", State: catalog.StateOK, Detail: "logged in to " + catalog.GitHubDomain + " over ssh"}}}, nil
}

func (*Login) Undo(context.Context, catalog.Setting) (settings.Change, error) {
	return settings.Change{}, contract.ErrNoUndo
}
