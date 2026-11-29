package engine

import (
	"context"
	"encoding/json"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"time"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/internal/application"
	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/engine/internal/infrastructure/files"
	"spwn.sh/core/engine/engine/internal/infrastructure/process"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/permissions"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/effect"
)

// value: where the program runs: its project folder, the current one when empty. Everything else about how it runs
// is its configuration.
type World struct {
	Project string
	// value: the effects of the plugins of the store, as the list of the store gives them; the core names none.
	Effects []effect.Effect
}

// value: the engine, composed: its calls, the calls a brick above may ask, every part that gives through the API,
// the ones of the spaces first, and every section of the configuration, the engine's own first.
type Core struct {
	Calls    []call.Handler
	Peers    *call.Router
	Parts    []extension.Extension
	Sections []configuration.Section
}

// value: where the configuration and the time are read from, as whoever composes the engine hands them.
type (
	Configuration = gateway.Configuration
	Clock         = gateway.Clock
)

// value: a tab a part gives, as the space that shows the tabs is told it.
type Tab struct {
	ID, Title, Display, Call string
}

// value: the machines, as a space gives them to the engine: the calls that answer for them, whether one is there,
// and a command run on one. An error it answers is already one a person can read.
type Fleet struct {
	Calls []call.Handler
	Find  func(ctx context.Context, machine string) error
	Run   func(ctx context.Context, machine string, command []string) (output string, exit int, err error)
}

// value: what every part gave, collected once, for the bricks of a space that own each concept.
type Given struct {
	Project string
	Effects []effect.Effect
	Keys    []extension.Key
	Checks  []extension.Check
	Glances []extension.Glance
}

// value: what stands on the engine, as the one file that names the bricks of the spaces hands it: the parts they
// give through the API, built from what every part gave, and the machines.
// invariant: the engine names no brick of a space. With nothing handed, it composes whole: no part of a space, and
// no machine.
type Spaces struct {
	Parts func(Given) []extension.Extension
	Fleet func(hypervisor string, tabs []Tab) Fleet
}

// value: the section the engine declares for itself, like any unit.
var section = configuration.Declare[contract.Settled]("engine", "How the Machine core runs.")

// invariant: the one place the configuration of the program is read from the process: its file and its environment.
func Compose(world World, spaces Spaces, extensions ...extension.Extension) (Core, error) {
	return Over(process.Configuration{Root: world.Project}, process.Clock{}, world, spaces, extensions...)
}

// value: the folder of the project that keeps the histories of the parts of the program.
const histories = ".spwn/histories"

// invariant: the engine holds whatever parts it is handed, none by name: the ones of the spaces and the extensions
// alike. Each concept is collected once and handed to the space, whose bricks give through the same API and are
// refused by the same rules. The configuration is resolved once, here: each part is handed its own section and no
// other. A program that cannot be composed, or whose configuration is wrong, is refused here, before any call runs.
// The time is read from the one clock it is handed, and told to every job.
func Over(source Configuration, clock Clock, world World, spaces Spaces, extensions ...extension.Extension) (Core, error) {
	project := world.Project
	if project == "" {
		project = "."
	}
	fleet := &reached{}
	resolved := map[string]configuration.Values{}
	kept := files.Histories{Root: filepath.Join(project, filepath.FromSlash(histories))}
	open := func(part extension.Extension) host.Open {
		return func(ctx context.Context, name string) (extension.Machine, error) {
			if err := fleet.Find(ctx, name); err != nil {
				return nil, err
			}
			handle := application.Handle{Machine: name, Fleet: fleet, Of: part, Project: os.DirFS(project), Values: resolved[part.Name], Kept: kept}
			return host.Scoped(part, handle), nil
		}
	}
	var (
		keys    []extension.Key
		checks  []extension.Check
		glances []extension.Glance
		jobs    []application.Job
	)
	held := map[string]bool{}
	for _, given := range world.Effects {
		if err := given.Sound(); err != nil {
			return Core{}, host.Refused.Of("the effect " + given.Name + ": " + err.Error())
		}
		if held[given.Name] {
			return Core{}, host.Refused.Of("the effect " + given.Name + ": it is listed twice")
		}
		held[given.Name] = true
	}
	consents := permissions.Compose()
	for _, given := range append([]extension.Extension{consents}, extensions...) {
		for _, key := range given.Keys {
			keys = append(keys, extension.Key{Name: key.Name, Plan: func(ctx context.Context, m extension.Machine, wanted json.RawMessage) ([]extension.Step, error) {
				own, err := open(given)(ctx, m.Name())
				if err != nil {
					return nil, err
				}
				return key.Plan(ctx, own, wanted)
			}})
		}
		for _, check := range given.Checks {
			checks = append(checks, extension.Check{Name: check.Name, Read: func(ctx context.Context, m extension.Machine) ([]extension.Finding, error) {
				own, err := open(given)(ctx, m.Name())
				if err != nil {
					return nil, err
				}
				return check.Read(ctx, own)
			}})
		}
		for _, glance := range given.Glances {
			glances = append(glances, extension.Glance{Name: glance.Name, Title: glance.Title, Read: func(ctx context.Context, m extension.Machine) (string, error) {
				own, err := open(given)(ctx, m.Name())
				if err != nil {
					return "", err
				}
				return glance.Read(ctx, own)
			}})
		}
		for _, job := range given.Jobs {
			jobs = append(jobs, application.Job{Name: given.Name + "." + job.Name, Run: func(ctx context.Context, name string, at time.Time) error {
				own, err := open(given)(ctx, name)
				if err != nil {
					return err
				}
				return job.Run(ctx, own, at)
			}})
		}
	}
	var above []extension.Extension
	if spaces.Parts != nil {
		above = spaces.Parts(Given{Project: project, Effects: world.Effects, Keys: keys, Checks: checks, Glances: glances})
	}
	parts := slices.Concat(above, []extension.Extension{consents}, extensions)
	if err := host.Validate(parts...); err != nil {
		return Core{}, err
	}
	var tabs []Tab
	for _, part := range parts {
		for _, tab := range part.Tabs {
			tabs = append(tabs, Tab{ID: tab.ID, Title: tab.Title, Display: tab.Display, Call: tab.Answers})
		}
	}
	sections := []configuration.Section{section}
	for _, part := range parts {
		if len(part.Configuration.Keys) > 0 {
			sections = append(sections, host.Section(part))
		}
	}
	file, err := source.File()
	if err != nil {
		return Core{}, configuration.Refused.Because("the file", err)
	}
	read, err := configuration.Resolve(sections, configuration.Source{File: file, Variable: source.Variable})
	if err != nil {
		return Core{}, err
	}
	maps.Copy(resolved, read)
	settled := configuration.Read[contract.Settled](resolved[section.Name])
	if spaces.Fleet != nil {
		fleet.given = spaces.Fleet(settled.Hypervisor, tabs)
	}
	engine := application.Engine{Extensions: extensions, Sections: sections, Resolved: resolved, Fleet: fleet, Clock: clock, Jobs: jobs}
	calls := slices.Concat(fleet.given.Calls, []call.Handler{
		call.Bind(contract.Extensions, engine.List),
		call.Bind(contract.ConfigurationOf, engine.Configuration),
		call.Bind(contract.BeatOf, engine.Beat),
	})
	for _, part := range parts {
		calls = append(calls, host.Calls(part, open(part))...)
	}
	peers := &call.Router{}
	peers.List(calls...)
	return Core{Calls: calls, Peers: peers, Parts: parts, Sections: sections}, nil
}

// value: the machines as a part of the program meets them: the ones a space gave, or none.
type reached struct {
	given Fleet
}

func (r *reached) Find(ctx context.Context, name string) error {
	if r.given.Find == nil {
		return host.NoMachine.Of(name)
	}
	return r.given.Find(ctx, name)
}

func (r *reached) Run(ctx context.Context, name string, command []string) (string, int, error) {
	if r.given.Run == nil {
		return "", 0, host.NoMachine.Of(name)
	}
	return r.given.Run(ctx, name, command)
}
