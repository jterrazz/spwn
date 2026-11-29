package engine

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"slices"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/host"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/engine/contract"
	"spwn.sh/core/machine/engine/internal/application"
	"spwn.sh/core/machine/machine"
	machines "spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/overview"
	"spwn.sh/core/machine/setting"
)

// value: where the program runs: the program that runs the machines, the `tart` of the PATH when empty, and the
// project folder, the current one when empty.
type World struct {
	Hypervisor string
	Project    string
}

// value: the Machine core, composed: its calls, and the calls a brick above may ask.
type Core struct {
	Calls []call.Handler
	Peers *call.Router
}

// invariant: the Machine core is this list of bricks, and it holds whatever extensions it is handed, none by name.
// Each concept is collected once and handed to the brick that owns it; the core's own bricks give through the same
// API, and are refused by the same rules. A program that cannot be composed is refused here, before any call runs.
func Compose(world World, extensions ...extension.Extension) (Core, error) {
	project := world.Project
	if project == "" {
		project = "."
	}
	fleet := &reached{}
	open := func(part extension.Extension) host.Open {
		return func(ctx context.Context, name string) (extension.Machine, error) {
			if err := fleet.Find(ctx, name); err != nil {
				return nil, err
			}
			return host.Scoped(part, application.Handle{Machine: name, Fleet: fleet, Kinds: part.Kinds, Project: os.DirFS(project)}), nil
		}
	}
	var (
		keys     []extension.Key
		settings []extension.Setting
		checks   []extension.Check
	)
	for _, given := range extensions {
		settings = append(settings, given.Settings...)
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
	}
	parts := append([]extension.Extension{
		overview.Compose(checks),
		setting.Compose(project, settings),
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
	fleet.Fleet = machine.Compose(world.Hypervisor, tabs)
	engine := application.Engine{Extensions: extensions}
	calls := slices.Concat(fleet.Calls, []call.Handler{call.Bind(contract.Extensions, engine.List)})
	for _, part := range parts {
		calls = append(calls, host.Calls(part, open(part))...)
	}
	peers := &call.Router{}
	peers.List(calls...)
	return Core{Calls: calls, Peers: peers}, nil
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
