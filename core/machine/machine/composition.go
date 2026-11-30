package machine

import (
	"context"
	"slices"
	"time"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/record"
	hypervisor "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/own"
	"spwn.sh/core/machine/machine/internal/infrastructure/replaced"
)

// value: the fleet as the engine holds it: the calls anyone asks, and the four things only the engine does for the
// parts it hosts and itself, naming the machines that are there, finding one, running a command on it and stopping it.
type Fleet struct {
	Calls    []call.Handler
	machines application.Machines
	made     func(ctx context.Context, name string) (bool, error)
	host     *own.Host
}

// value: where mac says this computer is a Mac, this Mac, then the fleet of the machines the released Spwn runs on
// it, read only, through the door runner with the owner's environment, read by name from variable: this Mac read by
// the door itself, the machines listed by the released command line, read through installs at its place in home, the
// home the engine opened, and read inside by `ssh`, never started, stopped or deleted; pages are what every part of
// the program shows on a machine.
func Replaced(runner system.Runner, installs system.Installs, home func(ctx context.Context) (string, error), variable func(name string) (string, bool), pages []contract.Page, mac bool) Fleet {
	host := &replaced.Host{Runner: runner, Installs: installs, Home: home, Env: replaced.Owner(variable), Fresh: replaced.Fresh}
	if mac {
		return Over(replaced.Local{Host: host}, pages)
	}
	return Over(host, pages)
}

// value: how the program runs its machines: `released`, the machines the released Spwn runs, read only, or `tart`,
// the machines this engine makes itself, in its own folder, through `core/machine/hypervisor`.
type Configured struct {
	Hypervisor string `json:"hypervisor" default:"released" help:"what runs the machines: released, the released Spwn's, read only; tart, the engine's own, only in the account its configuration names"`
}

var Section = configuration.Declare[Configured]("machines", "What runs the machines of this Mac.")

// value: whether the program was built for macOS, where this computer is a Mac unless a proof says otherwise.
const BuiltForAMac = replaced.OnAMac

// invariant: the engine makes and acts on machines of its own only where its configuration says `tart`; any other
// value, the default included, composes the released Spwn's machines, read only.
func Composes(values configuration.Values) bool {
	return configuration.Read[Configured](values).Hypervisor == "tart"
}

// value: the store of the machines the engine made, kept in its memory: each record is the fact that Spwn made the
// machine of its key on this Mac, never readable from inside the machine.
var Store = own.Store

// value: the owner's home as a machine shares a folder of it: its absolute path, the door of its files, and the
// account's own home as the system's list of users names it.
type Home = own.Home

// value: the machines the engine makes itself, on the hypervisor open answers, each known by its record kept on
// shelf, the memory of the engine: what a program composes only where its configuration says so.
// The port of root in a guest, root, is the one a stop sends the guest's own poweroff through, and the one a lockdown
// runs through; home is the owner's home, the only place a machine shares a folder of; locks says whether a machine
// made from an image of that name is locked down before it reaches the network.
func Own(open func(ctx context.Context) (hypervisor.Hypervisor, error), shelf record.Shelf, clock func() time.Time, pages []contract.Page, root func(name string, made bool, run func(ctx context.Context, argv []string) (system.Ran, error)) system.RootPort, home func(ctx context.Context) (Home, error), locks func(ctx context.Context, image string) (bool, error)) Fleet {
	host := &own.Host{Open: open, Book: record.Open(own.Store, own.Document, shelf), Clock: clock, Root: root, Home: home, Unshared: Unshared, Locks: locks}
	fleet := Over(host, pages)
	fleet.made, fleet.host = host.Made, host
	return fleet
}

// invariant: a guest another brick makes is Spwn's by the same record a machine made here is, written before its guest
// is made, under a name no guest and no record holds: so a build guest is a machine of the engine's making while it
// lives, its admin steps reaching root through the port any guest Spwn made uses. Only the engine's own machines are
// marked: the released Spwn's fleet refuses it.
func (f Fleet) Mark(ctx context.Context, name, image string) error {
	if f.host == nil {
		return contract.Released.Of(name)
	}
	return f.host.Mark(ctx, name, image)
}

// value: the login a guest's base gave its user `admin`, locked before an image is made from the guest, as the system
// it runs asks: on Linux its password locked as root, on macOS left to the lockdown each machine made from the image
// runs at its start.
func (f Fleet) Seal(ctx context.Context, name string, system hypervisor.System) error {
	if f.host == nil {
		return contract.Released.Of(name)
	}
	return f.host.Seal(ctx, name, system)
}

// value: the record of a guest another brick made, taken back by that brick once its guest is gone.
func (f Fleet) Unmark(ctx context.Context, name string) error {
	if f.host == nil {
		return contract.Released.Of(name)
	}
	return f.host.Unmark(ctx, name)
}

// value: the folders of the owner's home no machine shares, nor one above them: keys, the Mac's own data, and the
// roots that hold this program's tree and the released Spwn's.
var Unshared = slices.Clone(domain.Unshared)

func Over(host gateway.Host, pages []contract.Page) Fleet {
	machines := application.Machines{Host: host, Pages: pages, Unshared: Unshared}
	return Fleet{machines: machines, made: unmade, Calls: []call.Handler{
		call.Bind(contract.List, machines.List),
		call.Bind(contract.Read, machines.Read),
		call.Bind(contract.Create, machines.Create),
		call.Bind(contract.Start, machines.Start),
		call.Bind(contract.Stop, machines.Halt),
		call.Bind(contract.Delete, machines.Delete),
		call.Bind(contract.Edit, machines.Edit),
		call.Bind(contract.Restart, machines.Restart),
		call.Bind(contract.Cleanup, machines.Cleanup),
		call.BindWatch(contract.Watch, machines.Watch),
		call.Bind(contract.Logs, machines.Logs),
	}}
}

func unmade(context.Context, string) (bool, error) { return false, nil }

// value: whether Spwn made the machine of that name on this Mac, as the engine's memory keeps it: what a brick reads
// before it treats a machine as one Spwn made, and never a word of the machine itself. A machine of another host is
// never Spwn's.
func (f Fleet) Made(ctx context.Context, name string) (bool, error) {
	return f.made(ctx, name)
}

// value: the way into the machines of this Mac, each under the host key pinned for it; a machine's sshd as it is
// dialed, and what a command run there said; the guest's own program of this build.
type (
	Guests  = gateway.Guests
	Shell   = gateway.Shell
	Said    = gateway.Said
	Program = application.Program
)

// value: the guest's own program of a machine brought to this build's, through guests: only in a running machine
// this Mac's engine made, by its record, so never in a machine of the released Spwn or one made by hand.
func (f Fleet) Keep(ctx context.Context, name string, guests Guests, program Program) (contract.Program, error) {
	return application.Keeper{Machines: f.machines, Made: f.made, Guests: guests, Program: program}.Keep(ctx, name)
}

func (f Fleet) Find(ctx context.Context, name string) error {
	return f.machines.Find(ctx, name)
}

// value: the names of the machines that are there, in the order the host lists them.
func (f Fleet) Names(ctx context.Context) ([]string, error) {
	fleet, err := f.machines.List(ctx, contract.FleetInput{})
	if err != nil {
		return nil, err
	}
	names := make([]string, len(fleet.Machines))
	for i, listed := range fleet.Machines {
		names[i] = listed.Name
	}
	return names, nil
}

func (f Fleet) Run(ctx context.Context, name string, command []string) (contract.Ran, error) {
	return f.machines.Run(ctx, name, command)
}

// value: whether the machine ran and is stopped now, its disk kept; one that does not run is left as it is.
func (f Fleet) Stop(ctx context.Context, name string) (bool, error) {
	return f.machines.Stop(ctx, name)
}
