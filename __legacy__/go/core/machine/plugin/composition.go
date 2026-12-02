package plugin

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/machine/plugin/contract"
	"spwn.sh/core/machine/plugin/internal/application"
	"spwn.sh/core/machine/plugin/internal/infrastructure/library"
	"spwn.sh/core/machine/plugin/internal/infrastructure/memory"
)

// value: the store of the install records, which the engine keeps in its memory: only the owner's installs could
// fill it again, so a reset never empties it.
var Store = record.Declare("plugins.installs", record.Kept, contract.InstallDocument)

// value: what a machine renamed takes of the install records: each of its own, under its new name.
var Carried = memory.Carried(Store.Name)

// value: what the brick is handed: a plugin's file of the Library by its name and the names of every plugin, the
// shelf of the engine's memory, the port of root of each machine, the guard of `core/engine/system` that says
// whether a program reaches root by itself, and its confinement, which a script that is no admin step runs under on a
// Mac.
type Given struct {
	Plugin    func(ctx context.Context, name string) (raw []byte, found bool, err error)
	Plugins   func(ctx context.Context) ([]string, error)
	Shelf     record.Shelf
	Root      func(ctx context.Context, machine extension.Machine) (system.RootPort, error)
	Escalates func(program string) bool
	Confine   func(argv []string) []string
}

// invariant: the brick gives its calls through the same API an extension does, and reaches for nothing it is not
// handed; with no port of root, a plan with an admin step is refused before anything runs, and with no guard, so is a
// plan with any other step; with no confinement, so is a plan with a script on a Mac.
func Compose(given Given) extension.Extension {
	plugins := application.Plugins{
		Library:   library.Files{Read: given.Plugin, Names: given.Plugins},
		Records:   memory.Installs{Book: record.Open(Store, contract.InstallDocument, given.Shelf)},
		Root:      given.Root,
		Escalates: given.Escalates,
		Confine:   given.Confine,
	}
	return extension.Extension{
		Name:    "plugins",
		Summary: "What a plugin brings to a machine: installed in order, each app by its method, and taken back only as far as it added.",
		Grants:  []extension.Grant{extension.RunOnMachine},
		Calls: []extension.Call{
			extension.Bind(contract.List, plugins.List),
			extension.Bind(contract.Show, plugins.Show),
			extension.Bind(contract.InstallOf, plugins.Install),
			extension.Bind(contract.Update, plugins.Update),
			extension.Bind(contract.Remove, plugins.Remove),
			extension.Bind(contract.Move, plugins.Move),
		},
		Keys: []extension.Key{extension.PreparedOf("plugins", application.Listed, plugins.Prepare)},
	}
}
