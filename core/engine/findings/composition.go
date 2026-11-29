package findings

import (
	"context"

	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/findings/internal/application"
	"spwn.sh/core/kernel/call"
)

// value: what one check found on a machine, as the engine hands it: what it says, and the repair.
type Found struct {
	Says   string
	Repair string
}

// value: a check a part of the program gave, as the engine hands it: its name, and its read on a machine by name.
type Check struct {
	Name string
	Read func(ctx context.Context, machine string) ([]Found, error)
}

// value: what the engine collected: every check a part gave, and the names of the machines that are there.
type Given struct {
	Checks   []Check
	Machines func(ctx context.Context) ([]string, error)
}

// value: the brick as the engine holds it: its calls, and the count of what one machine needs, which the engine hands
// to the tree.
type Findings struct {
	Calls []call.Handler
	Count func(ctx context.Context, machine string) int
}

// invariant: the brick is handed every check the program was given and names none of them: the one list of what
// needs the owner, its rank and its counts are built from that alone.
func Compose(given Given) Findings {
	checks := make([]application.Check, len(given.Checks))
	for i, handed := range given.Checks {
		checks[i] = application.Check{Name: handed.Name, Read: func(ctx context.Context, machine string) ([]application.Found, error) {
			found, err := handed.Read(ctx, machine)
			if err != nil {
				return nil, err
			}
			read := make([]application.Found, len(found))
			for j, one := range found {
				read[j] = application.Found{Says: one.Says, Repair: one.Repair}
			}
			return read, nil
		}}
	}
	findings := application.Findings{Checks: checks, Machines: given.Machines}
	return Findings{Calls: []call.Handler{call.Bind(contract.List, findings.List)}, Count: findings.Count}
}
