package application

import (
	"context"
	"io/fs"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/host"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/machine/engine/contract"
	"spwn.sh/core/machine/engine/internal/application/ports"
)

type Engine struct {
	// invariant: the extensions are answered as the program listed them; none is known here by name.
	Extensions []extension.Extension
	Sections   []configuration.Section
	Resolved   map[string]configuration.Values
}

func (e Engine) List(context.Context, contract.NoInput) (contract.Build, error) {
	build := contract.Build{API: extension.API, Extensions: make([]contract.Extension, len(e.Extensions))}
	for i, given := range e.Extensions {
		listed := contract.Extension{
			Name: given.Name, Summary: given.Summary, Status: host.Status(given),
			Grants: []string{}, Kinds: []string{}, Calls: []string{}, Keys: []string{}, Tabs: []contract.Tab{}, Checks: []string{},
		}
		for _, grant := range given.Grants {
			listed.Grants = append(listed.Grants, string(grant))
		}
		if o := given.Outline; o != nil {
			listed.Kinds, listed.Calls, listed.Keys = append(listed.Kinds, o.Kinds...), append(listed.Calls, o.Calls...), append(listed.Keys, o.Keys...)
			listed.Checks = append(listed.Checks, o.Checks...)
			for _, tab := range o.Tabs {
				listed.Tabs = append(listed.Tabs, contract.Tab{ID: tab})
			}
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

// invariant: the configuration is answered as it was resolved when the program started, every section in the order
// its unit was listed; a secret says that it is set, never what it is.
func (e Engine) Configuration(context.Context, contract.NoInput) (contract.Configuration, error) {
	read := contract.Configuration{Sections: make([]contract.Section, len(e.Sections))}
	for i, section := range e.Sections {
		shown := section.Shown(e.Resolved[section.Name])
		keys := make([]contract.Key, len(section.Keys))
		for j, key := range section.Keys {
			keys[j] = contract.Key{Name: key.Name, Kind: key.Kind, Value: shown[key.Name], Variable: section.Variable(key.Name), Secret: key.Secret, Summary: key.Summary}
		}
		read.Sections[i] = contract.Section{Name: section.Name, Summary: section.Summary, Keys: keys}
	}
	return read, nil
}

// value: the machine a part of the program is handed: its name, a way to run a command on it, the entries of the
// project's store, and the one section of the configuration that part declared.
type Handle struct {
	Machine string
	Fleet   ports.Fleet
	Kinds   []extension.Kind
	Project fs.FS
	Values  configuration.Values
}

func (h Handle) Configuration() extension.Values { return h.Values }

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
