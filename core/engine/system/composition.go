package system

import (
	"context"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/internal/application"
	"spwn.sh/core/engine/system/internal/infrastructure/local"
	"spwn.sh/core/engine/system/internal/infrastructure/root"
)

// value: the programs of this computer, run through the one door.
func Programs() contract.Runner {
	return local.Runner{}
}

// value: the files of this computer below root, read and written through the one door; a root that is a link holds
// the folder it names, resolved once, here.
func Folder(root string) (contract.Files, error) {
	return local.Open(root)
}

// value: root in a guest, by `sudo -n` over the machine's own run, only where the machine's record says Spwn made it.
func Guest(name string, made bool, run func(ctx context.Context, argv []string) (contract.Ran, error)) contract.Root {
	return root.Guest{Name: name, Made: made, Run: run}
}

// value: root on a host, one authorization per plan asked through the program askpass names, run by programs, the
// door of this computer.
func Host(programs contract.Runner, askpass string) contract.Root {
	return root.Host{Programs: programs, Askpass: askpass}
}

// value: files that are only read, as the files of a machine the released Spwn runs: every write is refused,
// naming the machine.
func ReadOnly(files contract.Files, machine string) contract.Files {
	return application.ReadOnly{Files: files, Of: machine}
}
