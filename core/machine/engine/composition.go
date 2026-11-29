package engine

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/host"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/effect"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/engine/contract"
	"spwn.sh/core/machine/engine/internal/application"
	needs "spwn.sh/core/machine/engine/internal/application/contract"
	"spwn.sh/core/machine/engine/internal/infrastructure/files"
	"spwn.sh/core/machine/engine/internal/infrastructure/process"
	"spwn.sh/core/machine/machine"
	machines "spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/overview"
	"spwn.sh/core/machine/setting"
)

// value: where the program runs: its project folder, the current one when empty. Everything else about how it runs
// is its configuration.
type World struct {
	Project string
	// value: the effects of the plugins of the store, as the list of the store gives them; the core names none.
	Effects []effect.Effect
}

// value: the Machine core, composed: its calls, the calls a brick above may ask, every part that gives through the
// API, the core's own first, and every section of the configuration, the engine's own first.
type Core struct {
	Calls    []call.Handler
	Peers    *call.Router
	Parts    []extension.Extension
	Sections []configuration.Section
}

// value: the section the engine declares for itself, like any unit.
var section = configuration.Declare[contract.Settled]("engine", "How the Machine core runs.")

// invariant: the one place the configuration of the program is read from the process: its file and its environment.
func Compose(world World, extensions ...extension.Extension) (Core, error) {
	return Over(process.Configuration{Root: world.Project}, process.Clock{}, world, extensions...)
}

// value: the folder of the project that keeps the histories of the parts of the program.
const histories = ".spwn/histories"

// invariant: the Machine core is this list of bricks, and it holds whatever extensions it is handed, none by name.
// Each concept is collected once and handed to the brick that owns it; the core's own bricks give through the same
// API, and are refused by the same rules. The configuration is resolved once, here: each part is handed its own
// section and no other. A program that cannot be composed, or whose configuration is wrong, is refused here, before
// any call runs. The time is read from the one clock it is handed, and told to every job.
func Over(source needs.Configuration, clock needs.Clock, world World, extensions ...extension.Extension) (Core, error) {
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
	for _, given := range extensions {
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
	parts := append([]extension.Extension{
		overview.Compose(checks, glances),
		setting.Compose(project, world.Effects),
		machinefile.Compose(project, keys),
	}, extensions...)
	if err := host.Validate(parts...); err != nil {
		return Core{}, err
	}
	var tabs []machines.Tab
	for _, part := range parts {
		for _, tab := range part.Tabs {
			tabs = append(tabs, machines.Tab{ID: tab.ID, Title: tab.Title, Display: tab.Display, Call: tab.Answers})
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
	fleet.Fleet = machine.Compose(settled.Hypervisor, tabs)
	engine := application.Engine{Extensions: extensions, Sections: sections, Resolved: resolved, Fleet: fleet, Clock: clock, Jobs: jobs}
	calls := slices.Concat(fleet.Calls, []call.Handler{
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

// value: the fleet as a part of the program meets it: a machine that is not there, or cannot be reached, is said in
// the words of the API, whichever brick was asked.
type reached struct {
	machine.Fleet
}

func (r *reached) Find(ctx context.Context, name string) error {
	return said(name, r.Fleet.Find(ctx, name))
}

func (r *reached) Run(ctx context.Context, name string, command []string) (string, int, error) {
	ran, err := r.Fleet.Run(ctx, name, command)
	return ran.Output, ran.Exit, said(name, err)
}

func said(name string, err error) error {
	var known *failure.Error
	switch {
	case err == nil:
		return nil
	case errors.As(err, &known) && (known.Mode.Code == machines.NoMachine.Code || known.Mode.Code == machines.BadName.Code):
		return host.NoMachine.Of(name)
	}
	return host.Unreachable.Because(name, err)
}
