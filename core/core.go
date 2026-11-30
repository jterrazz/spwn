package core

import (
	"context"
	"errors"
	"slices"

	"spwn.sh/core/agent/agent"
	"spwn.sh/core/agent/skill"
	"spwn.sh/core/agent/team"
	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/system"
	systemcontract "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine"
	machines "spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/overview"
	"spwn.sh/core/machine/setting"
	"spwn.sh/core/os/project"
	projects "spwn.sh/core/os/project/contract"
)

type (
	World   = engine.World
	Core    = engine.Core
	Process = engine.Process
	Log     = engine.Log
)

// invariant: this file is the only place of the repository, outside the spaces and their proofs, that names a brick
// of a space. The engine is handed the bricks here and knows none of them; a program composes the core and never
// reaches into a space. The machines are the released Spwn's, read through the door and never started: no program
// of this tree runs a hypervisor.
var spaces = engine.Spaces{
	Parts: func(given engine.Given) []extension.Extension {
		return []extension.Extension{
			overview.Compose(given.Needs, given.Briefs),
			setting.Compose(given.Files, given.Effects),
			machinefile.Compose(given.Files, given.Keys, root),
		}
	},
	Declared: func(given engine.Given) engine.Declared {
		return machinefile.Declared(given.Files, given.Open(machinefile.Compose(given.Files, nil, nil)))
	},
	Calls: func(given engine.Given) []call.Handler {
		return project.Compose(given.Files)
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
			Stop: func(ctx context.Context, name string) (bool, error) {
				stopped, err := fleet.Stop(ctx, name)
				return stopped, said(name, err)
			},
		}
	},
	Mac: system.Programs(),
}

// invariant: root is reached through the one port of `core/engine/system`. This Mac is a host: no face draws its
// question yet, so every plan with an admin step is refused there before anything runs. Every other machine is a
// guest of the released Spwn; whether Spwn made it is read from a record the host keeps, never from the guest, and
// no brick of this tree keeps that record yet, so none says Spwn made it.
func root(_ context.Context, machine extension.Machine) (systemcontract.RootPort, error) {
	if machine.Name() == extension.ThisMac {
		return system.Host(""), nil
	}
	return system.Guest(machine.Name(), false, func(ctx context.Context, argv []string) (systemcontract.Ran, error) {
		ran, err := machine.Run(ctx, argv...)
		return systemcontract.Ran{Output: ran.Output, Exit: ran.Exit}, err
	}), nil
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

// value: the calls of the Agent space, which asks the Machine space through the calls the core answers, and keeps
// the agents, the skills and the teams as files, through the door, in yours, the folder the Library the program
// composed keeps the owner's own files in; an agent made from another is read through that Library. Whose they are,
// and where a project named keeps its own, is asked of the project brick: the project's, when the folder is one, and
// the owner's own Library's when it is none. The asking goes one way: the project brick never asks for agents. The
// agents' calls join the peers, since the teams ask them who belongs to each.
func Agents(composed Core, library agent.Library, yours string) []call.Handler {
	where := func(ctx context.Context, project string) (string, string, bool, error) {
		shown, err := call.Ask(ctx, composed.Peers, projects.Show, projects.Named{Project: project})
		var known *failure.Error
		if errors.As(err, &known) && (known.Mode.Code == projects.NoProject.Code || known.Mode.Code == projects.UnknownProject.Code) {
			return "", "", false, nil
		}
		return shown.Name, shown.Folder, err == nil, err
	}
	whose := func(ctx context.Context) (string, error) {
		name, _, _, err := where(ctx, "")
		return name, err
	}
	agents := agent.Compose(composed.Peers, yours, system.Folder, library, where)
	composed.Peers.List(agents...)
	return slices.Concat(agents, skill.Compose(yours, system.Folder, whose), team.Compose(composed.Peers, yours, system.Folder, whose))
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
