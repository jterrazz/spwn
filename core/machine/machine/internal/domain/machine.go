package domain

import (
	"regexp"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machine/contract"
)

type State string

const (
	Stopped State = "stopped"
	Running State = "running"
)

type Machine struct {
	Name  string
	State State
	// value: the system a virtual machine runs, `macos` or `linux`; empty for a machine whose system is not known here.
	System string
}

// value: how many virtual machines running macOS a Mac runs at once: the most macOS lets one Mac run.
const MostMacs = 2

const MacOS = "macos"

var name = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}$`)

// invariant: a name is a machine's, lowercase letters, digits and dashes, or the name of the computer itself, which
// no machine can take.
func Named(raw string) (string, error) {
	if raw != extension.ThisMac && !name.MatchString(raw) {
		return "", contract.BadName.Of(raw)
	}
	return raw, nil
}

func Find(fleet []Machine, name string) (Machine, error) {
	for _, machine := range fleet {
		if machine.Name == name {
			return machine, nil
		}
	}
	return Machine{}, contract.NoMachine.Of(name)
}

// invariant: a running machine cannot be started.
func Start(machine Machine) (Machine, error) {
	if machine.State == Running {
		return machine, contract.AlreadyRunning.Of(machine.Name)
	}
	machine.State = Running
	return machine, nil
}

// invariant: a machine running macOS is not started while two others run on this Mac, since macOS runs two at most;
// the refusal names the two that run.
func Room(fleet []Machine, machine Machine) error {
	if machine.System != MacOS {
		return nil
	}
	var running []string
	for _, other := range fleet {
		if other.Name != machine.Name && other.System == MacOS && other.State == Running {
			running = append(running, other.Name)
		}
	}
	if len(running) >= MostMacs {
		return contract.TwoMacs.Of(machine.Name + ": " + strings.Join(running, " and ") + " run")
	}
	return nil
}

// invariant: a running machine is not deleted: what it holds in memory would be lost with its disk, so it is stopped
// first, by its owner.
func Deletable(machine Machine) error {
	if machine.State == Running {
		return contract.Running.Of(machine.Name)
	}
	return nil
}

// invariant: only a running machine runs a command.
func Runs(machine Machine) error {
	if machine.State != Running {
		return contract.NotRunning.Of(machine.Name)
	}
	return nil
}
