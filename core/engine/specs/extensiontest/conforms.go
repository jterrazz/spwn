package extensiontest

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/confirmation"
)

// value: a machine that answers nothing and notes which grant each reach would need.
type probe struct {
	reached []extension.Grant
}

func (p *probe) Name() string { return "probe" }

func (p *probe) Run(context.Context, ...string) (extension.Ran, error) {
	p.reached = append(p.reached, extension.RunOnMachine)
	return extension.Ran{Exit: 127}, nil
}

func (p *probe) Entries(context.Context, string) ([]extension.Entry, error) { return nil, nil }

func (p *probe) Home(context.Context) (extension.Home, error) {
	p.reached = append(p.reached, extension.HostFiles)
	return nil, errors.New("the probe has no home")
}

func (p *probe) Configuration() extension.Values { return extension.Values{} }

func (p *probe) Engine() int { return 0 }

func (p *probe) Remember(context.Context, string, json.RawMessage) error { return nil }

func (p *probe) History(context.Context, string) ([]json.RawMessage, error) { return nil, nil }

func (p *probe) TurnedOn(context.Context) (bool, error) { return true, nil }

func (p *probe) Turn(context.Context, bool) (string, error) { return "", nil }

func (p *probe) Wanted(context.Context, string) (string, json.RawMessage, error) { return "", nil, nil }

func (p *probe) Start(context.Context) (bool, error) {
	p.reached = append(p.reached, extension.StartMachine)
	return false, errors.New("the probe starts nothing")
}

func (p *probe) Read(context.Context, string, string) ([]byte, error) {
	p.reached = append(p.reached, extension.HomeFiles)
	return nil, errors.New("the probe holds no file")
}

func (p *probe) Remove(context.Context, string, string) error {
	p.reached = append(p.reached, extension.HomeFiles)
	return errors.New("the probe holds no file")
}

func (p *probe) Installed(context.Context, string) (bool, error) {
	p.reached = append(p.reached, extension.HomeFiles)
	return false, errors.New("the probe holds no program")
}

func (p *probe) Root(context.Context, string) (extension.Rooted, error) {
	p.reached = append(p.reached, extension.RunAsRoot)
	return nil, errors.New("the probe runs nothing as root")
}

// invariant: one suite per concept of the API, which the specs of every extension run: what passes it can be held
// by the core, whoever wrote it.
func Conforms(t *testing.T, e extension.Extension) {
	ctx := confirmation.Given(context.Background())

	t.Run("the extension: the core can hold it", func(t *testing.T) {
		if err := host.Validate(e); err != nil {
			t.Error(err)
		}
	})
	t.Run("a call: it says how it is used and how each failure is repaired", func(t *testing.T) {
		for _, bound := range e.Calls {
			meta := bound(nil).Meta()
			if meta.Summary == "" || !strings.HasPrefix(meta.Example, meta.Brick()+" "+meta.Verb()) {
				t.Errorf("%s: its summary is empty, or its example is not its own command", meta.Name)
			}
			for _, mode := range meta.Errors {
				if !strings.HasPrefix(string(mode.Code), e.Name+".") || mode.When == "" || mode.Repair == "" {
					t.Errorf("%s: the failure %s is not the extension's own, or has no repair", meta.Name, mode.Code)
				}
			}
		}
	})
	t.Run("a page: the call that answers it destroys nothing", func(t *testing.T) {
		for _, shown := range e.Pages {
			for _, bound := range e.Calls {
				if meta := bound(nil).Meta(); meta.Name == shown.Answers && meta.Confirms {
					t.Errorf("the page %s is answered by %s, which asks for a confirmation", shown.ID, meta.Name)
				}
			}
		}
	})
	t.Run("a page of blocks: its presenter answers a sound document of its pattern, for an answer that holds nothing", func(t *testing.T) {
		for _, shown := range e.Pages {
			if shown.Blocks == nil {
				continue
			}
			document, err := shown.Blocks(json.RawMessage(`{}`))
			if err != nil {
				t.Errorf("the page %s: its presenter fails on an answer that holds nothing: %v", shown.ID, err)
				continue
			}
			if err := document.Sound(); err != nil {
				t.Errorf("the page %s: %v", shown.ID, err)
			}
			if err := document.Fits(shown.Pattern); err != nil {
				t.Errorf("the page %s: %v", shown.ID, err)
			}
		}
	})
	t.Run("a page of blocks: its presenter refuses what is no document", func(t *testing.T) {
		for _, shown := range e.Pages {
			if shown.Blocks == nil {
				continue
			}
			if _, err := shown.Blocks(json.RawMessage(`[`)); err == nil {
				t.Errorf("the page %s: its presenter drew what is no document", shown.ID)
			}
		}
	})
	t.Run("a key: it refuses a document that is not its own", func(t *testing.T) {
		for _, key := range e.Keys {
			if _, err := key.Plan(ctx, &probe{}, json.RawMessage(`{"no-key-declares-this":true}`)); err == nil {
				t.Errorf("the key %s planned a document it does not declare", key.Name)
			}
		}
	})
	t.Run("a check: it answers on a machine that answers nothing", func(t *testing.T) {
		for _, check := range e.Checks {
			if _, err := check.Read(ctx, &probe{}); err != nil {
				t.Errorf("the check %s fails where it should find: %v", check.Name, err)
			}
		}
	})
	t.Run("a brief: it says its line on a machine that answers nothing", func(t *testing.T) {
		for _, shown := range e.Pages {
			if shown.Brief == nil {
				continue
			}
			if line, err := shown.Brief(ctx, &probe{}); err != nil || line == "" || strings.ContainsAny(line, "\n") {
				t.Errorf("the page %s says %q, %v: it owes the overview and the menu bar one line", shown.ID, line, err)
			}
		}
	})
	t.Run("a configuration: every key says what it is for, and a secret has no default", func(t *testing.T) {
		section := host.Section(e)
		if err := section.Sound(); err != nil {
			t.Error(err)
		}
		for _, key := range section.Keys {
			if strings.TrimSuffix(key.Summary, ".") != key.Summary || strings.ContainsAny(key.Summary, "\n") {
				t.Errorf("the key %s: its sentence is a line with no full stop, which the reference page ends", key.Name)
			}
		}
	})
	t.Run("a grant: nothing is reached that is not declared", func(t *testing.T) {
		reached := &probe{}
		for _, bound := range e.Calls {
			_, _ = bound(reached).Invoke(ctx, json.RawMessage(`{}`), nil)
		}
		for _, check := range e.Checks {
			_, _ = check.Read(ctx, reached)
		}
		for _, key := range e.Keys {
			_, _ = key.Plan(ctx, reached, json.RawMessage(`null`))
		}
		for _, shown := range e.Pages {
			if shown.Brief != nil {
				_, _ = shown.Brief(ctx, reached)
			}
		}
		for _, job := range e.Jobs {
			_ = job.Run(ctx, reached, time.Unix(0, 0))
		}
		for _, grant := range reached.reached {
			if !slices.Contains(e.Grants, grant) {
				t.Errorf("it reaches %s, which its grants do not declare", grant)
			}
		}
	})
}
