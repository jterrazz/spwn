package system

import (
	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/internal/application"
	"spwn.sh/core/engine/system/internal/infrastructure/local"
)

// value: the programs of this computer, run through the one door.
func Programs() contract.Runner {
	return local.Runner{}
}

// value: the programs installed on this computer, read through the one door and never run by it.
func Installs() contract.Installs {
	return local.Installs{}
}

// value: the files of this computer below root, read and written through the one door; a root that is a link holds
// the folder it names, resolved once, here.
func Folder(root string) (contract.Files, error) {
	return local.Open(root)
}

// value: files that are only read, as the files of a machine the released Spwn runs: every write is refused,
// naming the machine.
func ReadOnly(files contract.Files, machine string) contract.Files {
	return application.ReadOnly{Files: files, Of: machine}
}

// value: git, run by the runner it is handed as a typed program: found on path, with home as its home, never looking
// for a repository above ceiling, the folder of its copies, and none of the owner's configuration, hooks or prompts.
func Git(runner contract.Runner, path, home, ceiling string) contract.Git {
	return application.Git{Runner: runner, Path: path, Home: home, Ceiling: ceiling}
}
