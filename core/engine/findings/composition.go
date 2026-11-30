package findings

import (
	"context"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/findings/internal/application"
	"spwn.sh/core/engine/findings/internal/infrastructure/peers"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
)

// value: the memory as the engine hands it once it is open, which the brick is composed before.
type lazy struct{ shelf func() record.Shelf }

func (l lazy) Put(ctx context.Context, store, key string, document []byte) error {
	return l.shelf().Put(ctx, store, key, document)
}

func (l lazy) Get(ctx context.Context, store, key string) ([]byte, bool, error) {
	return l.shelf().Get(ctx, store, key)
}

func (l lazy) List(ctx context.Context, store string) ([]record.Row, error) {
	return l.shelf().List(ctx, store)
}

func (l lazy) All(ctx context.Context) ([]record.Row, error) { return l.shelf().All(ctx) }

func (l lazy) Delete(ctx context.Context, store, key string) error {
	return l.shelf().Delete(ctx, store, key)
}

func (l lazy) Amend(ctx context.Context, store, key string, change func([]byte, bool) ([]byte, error)) error {
	return l.shelf().Amend(ctx, store, key, change)
}

func (l lazy) Empty(ctx context.Context, stores ...string) error {
	return l.shelf().Empty(ctx, stores...)
}

func (l lazy) Rekey(ctx context.Context, moves []record.Move) error {
	return l.shelf().Rekey(ctx, moves)
}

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

// value: another Mac that reports what it needs, as the link hands it: its name, and its read of `needs.list` there.
type Reporter struct {
	Mac  string
	Read func(ctx context.Context) ([]contract.Need, error)
}

// value: the store of what each device tried, which the engine hands the memory with every store a brick declares.
var Store = application.Store

// value: what the engine collected: every check a part gave, the names of the machines that are there, the program's
// own list of calls, on which this Mac's permissions are asked and its book of devices is read, none for a program
// that reads none, the other Macs that report, as the link lists them at each reading: none with no link, and the
// shelf of the memory, read at each use, which keeps what each device tried and what the owner cleared: with none,
// nothing is kept of what was tried, and a clear lasts the process alone.
type Given struct {
	Checks    []Check
	Machines  func(ctx context.Context) ([]string, error)
	Peers     *call.Router
	Reporters func() []Reporter
	Shelf     func() record.Shelf
}

// value: the store the clears are kept in, which the engine opens with the memory.
var ClearedStore = application.ClearedStore

// value: what a machine renamed takes of the clears: every need this Mac read of it and the owner cleared, under the
// id the same need has under the new name.
var Carried = application.Carried

// value: the brick as the engine holds it: its calls, the count of what one machine needs, which the engine hands to
// the tree, the needs this Mac read of one machine, ranked, which it hands to the overview, and what the link tells
// it a device tried.
type Findings struct {
	Calls []call.Handler
	Count func(ctx context.Context, machine string) int
	Of    func(ctx context.Context, machine string) []contract.Need
	Tried func(ctx context.Context, device devices.Row)
}

// invariant: the brick is handed every check the program was given and names none of them: the one list of what
// needs the owner, its rank and its counts are built from that alone, with what this Mac gives Spwn and what the other
// Macs report.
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
	reporters := func() []application.Reporter {
		if given.Reporters == nil {
			return nil
		}
		handed := given.Reporters()
		reporters := make([]application.Reporter, len(handed))
		for i, one := range handed {
			reporters[i] = application.Reporter{Mac: one.Mac, Read: one.Read}
		}
		return reporters
	}
	var shelf record.Shelf = record.InProcess()
	if given.Shelf != nil {
		shelf = lazy{given.Shelf}
	}
	findings := application.Findings{Checks: checks, Machines: given.Machines, Reporters: reporters, Cleared: application.OpenCleared(shelf), Shelf: given.Shelf}
	if given.Peers != nil {
		findings.Mac = peers.Mac{Peers: given.Peers}
		findings.Book = peers.Book{Peers: given.Peers}
	}
	return Findings{
		Calls: []call.Handler{
			call.Bind(contract.List, findings.List),
			call.Bind(contract.Show, findings.Show),
			call.BindPlan(contract.Fixing, findings.Fix, findings.Plan),
			call.BindPlan(contract.Clear, findings.Clear, findings.ClearPlan),
		},
		Count: findings.Count,
		Of:    findings.Of,
		Tried: findings.Tried,
	}
}
