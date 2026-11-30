package domain

import (
	"regexp"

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
}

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

// invariant: only a running machine runs a command.
func Runs(machine Machine) error {
	if machine.State != Running {
		return contract.NotRunning.Of(machine.Name)
	}
	return nil
}
