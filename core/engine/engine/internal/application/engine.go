package application

import (
	"context"
	"encoding/json"
	"io/fs"
	"time"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/configuration"
)

type Engine struct {
	// invariant: the extensions are answered as the program listed them; none is known here by name.
	Extensions []extension.Extension
	Sections   []configuration.Section
	Resolved   map[string]configuration.Values
	Fleet      gateway.Fleet
	Clock      gateway.Clock
	Jobs       []Job
}

func (e Engine) List(context.Context, contract.NoInput) (contract.Build, error) {
	build := contract.Build{API: extension.API, Extensions: make([]contract.Extension, len(e.Extensions))}
	for i, given := range e.Extensions {
		listed := contract.Extension{
			Name: given.Name, Summary: given.Summary, Status: host.Status(given),
			Grants: []string{}, Kinds: []string{}, Calls: []string{}, Keys: []string{}, Tabs: []contract.Tab{}, Checks: []string{},
			Glances: []string{}, Jobs: []string{}, Histories: []string{},
		}
		for _, grant := range given.Grants {
			listed.Grants = append(listed.Grants, string(grant))
		}
		if o := given.Outline; o != nil {
			listed.Kinds, listed.Calls, listed.Keys = append(listed.Kinds, o.Kinds...), append(listed.Calls, o.Calls...), append(listed.Keys, o.Keys...)
			listed.Checks = append(listed.Checks, o.Checks...)
			listed.Glances = append(listed.Glances, o.Glances...)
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
		for _, glance := range given.Glances {
			listed.Glances = append(listed.Glances, glance.Name)
		}
		for _, job := range given.Jobs {
			listed.Jobs = append(listed.Jobs, job.Name)
		}
		for _, history := range given.Histories {
			listed.Histories = append(listed.Histories, history.Name)
		}
		build.Extensions[i] = listed
	}
	return build, nil
}

// value: one job as the engine holds it: named after the part that gives it, and run for the machine of that name.
type Job struct {
	Name string
	Run  func(ctx context.Context, machine string, at time.Time) error
}

// invariant: one beat reads the clock once and tells every job the same time, in the order the parts were listed. A
// job that fails stops no other: the beat fails after all of them ran, in the words of the first that failed.
func (e Engine) Beat(ctx context.Context, in contract.OnMachine) (contract.Beat, error) {
	if err := e.Fleet.Find(ctx, in.Machine); err != nil {
		return contract.Beat{}, err
	}
	beat := contract.Beat{Machine: in.Machine, Jobs: []string{}}
	at := e.Clock.Now()
	var failed error
	for _, job := range e.Jobs {
		if err := job.Run(ctx, in.Machine, at); err != nil && failed == nil {
			failed = contract.JobFailed.Because(job.Name, err)
		}
		beat.Jobs = append(beat.Jobs, job.Name)
	}
	return beat, failed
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
// project's store, the one section of the configuration that part declared, and the histories it declared.
type Handle struct {
	Machine string
	Fleet   gateway.Fleet
	Of      extension.Extension
	Project fs.FS
	Values  configuration.Values
	Kept    gateway.Histories
}

// value: the name a history is kept under: the part, the machine, the history.
func (h Handle) kept(history string) string {
	return h.Of.Name + "/" + h.Machine + "/" + history
}

func (h Handle) Remember(ctx context.Context, history string, document json.RawMessage) error {
	keeps, err := host.Keeps(h.Of, history)
	if err != nil {
		return err
	}
	return h.Kept.Append(ctx, h.kept(history), document, keeps)
}

func (h Handle) History(ctx context.Context, history string) ([]json.RawMessage, error) {
	if _, err := host.Keeps(h.Of, history); err != nil {
		return nil, err
	}
	kept, err := h.Kept.Read(ctx, h.kept(history))
	if err != nil {
		return nil, err
	}
	documents := make([]json.RawMessage, len(kept))
	for i, document := range kept {
		documents[i] = document
	}
	return documents, nil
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
	for _, declared := range h.Of.Kinds {
		if declared.Name == kind {
			return host.Entries(declared, h.Project)
		}
	}
	return nil, nil
}
