package core

import (
	"context"
	"errors"
	"path/filepath"
	"slices"
	"sync"

	"spwn.sh/core/agent/agent"
	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/system"
	systemcontract "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/machine/hypervisor"
	guests "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/image"
	"spwn.sh/core/machine/machine"
	machines "spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/overview"
	"spwn.sh/core/machine/setting"
	"spwn.sh/core/os/project"
)

type (
	World   = engine.World
	Core    = engine.Core
	Process = engine.Process
	Log     = engine.Log
)

// invariant: this file is the only place of the repository, outside the spaces and their proofs, that names a brick
// of a space. The engine is handed the bricks here and knows none of them; a program composes the core and never
// reaches into a space. The machines are the released Spwn's, read through the door and never started, except where
// the configuration says `machines.hypervisor: tart`: there the machines are the engine's own, run by its own `tart`.
var spaces = engine.Spaces{
	Stores:   []record.Store{machine.Store, image.Store},
	Sections: []configuration.Section{machine.Section},
	Parts: func(given engine.Given) []extension.Extension {
		return []extension.Extension{
			overview.Compose(given.Needs, given.Briefs),
			setting.Compose(given.Files, given.Effects),
			machinefile.Compose(given.Files, given.Keys, rooted(given.Made)),
		}
	},
	Declared: func(given engine.Given) engine.Declared {
		return machinefile.Declared(given.Files, given.Open(machinefile.Compose(given.Files, nil, nil)))
	},
	Calls: func(given engine.Given) []call.Handler {
		return project.Compose(given.Files)
	},
	Fleet: func(reach engine.Reach) engine.Fleet {
		shown := make([]machines.Page, len(reach.Pages))
		for i, given := range reach.Pages {
			shown[i] = machines.Page{ID: given.ID, Title: given.Title, Icon: given.Icon, Order: given.Order, Pattern: given.Pattern, Call: given.Call, Code: given.Code}
		}
		fleet, images := machine.Replaced(system.Programs(), reach.Variable, shown), image.Released()
		if machine.Composes(reach.Values[machine.Section.Name]) {
			open := opener(reach.Data)
			fleet = machine.Own(open, reach.Shelf, reach.Now, shown, system.Guest, homed(reach.Variable))
			images = image.Own(open, reach.Shelf, reach.Now)
		}
		return engine.Fleet{
			Calls: slices.Concat(fleet.Calls, images),
			Names: fleet.Names,
			Find: func(ctx context.Context, name string) error {
				return said(name, fleet.Find(ctx, name))
			},
			Run: func(ctx context.Context, name string, command []string) (string, int, error) {
				ran, err := fleet.Run(ctx, name, command)
				return ran.Output, ran.Exit, said(name, err)
			},
			Stop: func(ctx context.Context, name string) (bool, error) {
				stopped, err := fleet.Stop(ctx, name)
				return stopped, said(name, err)
			},
			Made: fleet.Made,
		}
	},
	Mac: system.Programs(),
}

// invariant: the engine's own hypervisor is opened once, at the first call that needs it, on the engine's own folder
// of data and its own `tart`, placed there first when nothing stands at its place; a hypervisor that could not be
// opened is asked again at the next call.
func opener(data string) func(ctx context.Context) (guests.Hypervisor, error) {
	var (
		mu     sync.Mutex
		opened guests.Hypervisor
	)
	return func(ctx context.Context) (guests.Hypervisor, error) {
		mu.Lock()
		defer mu.Unlock()
		if opened != nil {
			return opened, nil
		}
		files, err := system.Folder(data)
		if err != nil {
			return nil, err
		}
		composed, err := hypervisor.Tart(ctx, system.Programs(), system.Installs(), files, data)
		if err != nil {
			return nil, err
		}
		opened = composed
		return opened, nil
	}
}

// invariant: the home a machine shares folders of is the owner's, read from the one variable the engine reads it by,
// absolute and written clean, and opened as a folder of `core/engine/system`, whose door reaches nothing past it and
// follows no link; a home that is not one shares nothing.
func homed(variable func(name string) (string, bool)) func(ctx context.Context) (machine.Home, error) {
	return func(context.Context) (machine.Home, error) {
		home, set := variable("HOME")
		if !set || !filepath.IsAbs(home) || filepath.Clean(home) != home {
			return machine.Home{}, machines.BadMount.Of("the home " + home)
		}
		files, err := system.Folder(home)
		if err != nil {
			return machine.Home{}, err
		}
		return machine.Home{Path: home, Files: files}, nil
	}
}

// invariant: root is reached through the one port of `core/engine/system`. This Mac is a host: no face draws its
// question yet, so every plan with an admin step is refused there before anything runs. Every other machine is a
// guest; whether Spwn made it is read from the record the engine of this Mac wrote when it made it, never from the
// guest, and a record that cannot be read says Spwn did not.
func rooted(made func(ctx context.Context, name string) (bool, error)) func(ctx context.Context, machine extension.Machine) (systemcontract.RootPort, error) {
	return func(ctx context.Context, machine extension.Machine) (systemcontract.RootPort, error) {
		if machine.Name() == extension.ThisMac {
			return system.Host(""), nil
		}
		spwns, err := made(ctx, machine.Name())
		if err != nil {
			return nil, err
		}
		return system.Guest(machine.Name(), spwns, func(ctx context.Context, argv []string) (systemcontract.Ran, error) {
			ran, err := machine.Run(ctx, argv...)
			return systemcontract.Ran{Output: ran.Output, Exit: ran.Exit}, err
		}), nil
	}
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
