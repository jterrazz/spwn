package application

import (
	"context"
	"io/fs"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/host"
	"spwn.sh/core/machine/engine/contract"
	"spwn.sh/core/machine/engine/internal/application/ports"
)

type Engine struct {
	// invariant: the extensions are answered as the program listed them; none is known here by name.
	Extensions []extension.Extension
}

func (e Engine) List(context.Context, contract.NoInput) (contract.Build, error) {
	build := contract.Build{API: extension.API, Extensions: make([]contract.Extension, len(e.Extensions))}
	for i, given := range e.Extensions {
		listed := contract.Extension{
			Name: given.Name, Summary: given.Summary,
			Grants: []string{}, Kinds: []string{}, Calls: []string{}, Keys: []string{}, Settings: []string{}, Tabs: []contract.Tab{}, Checks: []string{},
		}
		for _, grant := range given.Grants {
			listed.Grants = append(listed.Grants, string(grant))
		}
		for _, kind := range given.Kinds {
			listed.Kinds = append(listed.Kinds, kind.Name)
		}
		for _, bound := range given.Calls {
			listed.Calls = append(listed.Calls, bound(nil).Meta().Name)
		}
		for _, key := range given.Keys {
			listed.Keys = append(listed.Keys, key.Name)
		}
		for _, setting := range given.Settings {
			listed.Settings = append(listed.Settings, setting.Name)
		}
		for _, tab := range given.Tabs {
			listed.Tabs = append(listed.Tabs, contract.Tab{ID: tab.ID, Title: tab.Title, Display: tab.Display, Call: tab.Answers})
		}
		for _, check := range given.Checks {
			listed.Checks = append(listed.Checks, check.Name)
		}
		build.Extensions[i] = listed
	}
	return build, nil
}

// value: the machine a part of the program is handed: its name, a way to run a command on it, and the entries of
// the project's store.
type Handle struct {
	Machine string
	Fleet   ports.Fleet
	Kinds   []extension.Kind
	Project fs.FS
}

func (h Handle) Name() string { return h.Machine }

func (h Handle) Run(ctx context.Context, command ...string) (extension.Ran, error) {
	output, exit, err := h.Fleet.Run(ctx, h.Machine, command)
	if err != nil {
		return extension.Ran{}, err
	}
	return extension.Ran{Output: output, Exit: exit}, nil
}

func (h Handle) Entries(_ context.Context, kind string) ([]extension.Entry, error) {
	for _, declared := range h.Kinds {
		if declared.Name == kind {
			return host.Entries(declared, h.Project)
		}
	}
	return nil, nil
}
