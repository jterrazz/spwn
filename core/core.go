package core

import (
	"context"
	"errors"

	"spwn.sh/core/agent/agent"
	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/system"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/hypervisor"
	"spwn.sh/core/machine/machine"
	machines "spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/overview"
	"spwn.sh/core/machine/setting"
)

type (
	World   = engine.World
	Core    = engine.Core
	Process = engine.Process
	Log     = engine.Log
)

// invariant: this file is the only place of the repository, outside the spaces and their proofs, that names a brick
// of a space. The engine is handed the bricks here and knows none of them; a program composes the core and never
// reaches into a space. The machines are the released Spwn's, read through the door and never started or stopped;
// the engine's own, kept in its own folder of machines, are the hypervisor brick's, the only one that runs `tart`, the
// one Homebrew installed and never one found on a PATH, and only the quit asks it yet, to list the ones that run and
// stop each one.
var spaces = engine.Spaces{
	Parts: func(given engine.Given) []extension.Extension {
		return []extension.Extension{
			overview.Compose(given.Checks, given.Briefs),
			setting.Compose(given.Files, given.Effects),
			machinefile.Compose(given.Files, given.Keys),
		}
	},
	Declared: func(given engine.Given) engine.Declared {
		return machinefile.Declared(given.Files, given.Open(machinefile.Compose(given.Files, nil)))
	},
	Fleet: func(variable func(string) (string, bool), pages []engine.Page) engine.Fleet {
		shown := make([]machines.Page, len(pages))
		for i, given := range pages {
			shown[i] = machines.Page{ID: given.ID, Title: given.Title, Icon: given.Icon, Order: given.Order, Pattern: given.Pattern, Call: given.Call, Code: given.Code}
		}
		fleet := machine.Replaced(system.Programs(), variable, shown)
		return engine.Fleet{
			Calls: fleet.Calls,
			Names: fleet.Names,
			Find: func(ctx context.Context, name string) error {
				return said(name, fleet.Find(ctx, name))
			},
			Run: func(ctx context.Context, name string, command []string) (string, int, error) {
				ran, err := fleet.Run(ctx, name, command)
				return ran.Output, ran.Exit, said(name, err)
			},
		}
	},
	Guests: func(data string) engine.Guests {
		own, err := hypervisor.Tart(context.Background(), system.Programs(), system.Installs(), data)
		if err != nil {
			return engine.Guests{Running: func(context.Context) ([]string, error) { return nil, err }}
		}
		return engine.Guests{
			Running: func(ctx context.Context) ([]string, error) {
				guests, err := own.Guests(ctx)
				if err != nil {
					return nil, err
				}
				running := []string{}
				for _, guest := range guests {
					if guest.Running {
						running = append(running, guest.Name)
					}
				}
				return running, nil
			},
			Stop: own.Stop,
		}
	},
	Mac: system.Programs(),
}

// invariant: the core is the engine with the bricks of the spaces standing on it; it holds whatever extensions it
// is handed, none by name, and the empty list included.
func Compose(world World, extensions ...extension.Extension) (Core, error) {
	return engine.Compose(world, spaces, extensions...)
}

// invariant: the same core, with the configuration and the time read from where a proof says.
func Over(source engine.Configuration, clock engine.Clock, world World, extensions ...extension.Extension) (Core, error) {
	return engine.Over(source, clock, world, spaces, extensions...)
}

// value: the calls of the Agent space, which asks the Machine space through the calls the core answers.
func Agents(composed Core) []call.Handler {
	return agent.Compose(composed.Peers)
}

// invariant: a machine that is not there, or cannot be reached, is said in the words of the API, whichever brick
// was asked; one the released Spwn still runs is refused in the words of its brick.
func said(name string, err error) error {
	var known *failure.Error
	switch {
	case err == nil:
		return nil
	case errors.As(err, &known) && (known.Mode.Code == machines.NoMachine.Code || known.Mode.Code == machines.BadName.Code):
		return host.NoMachine.Of(name)
	case errors.As(err, &known) && known.Mode.Code == machines.Released.Code:
		return known
	}
	return host.Unreachable.Because(name, err)
}
