package machine

import (
	"context"
	"errors"
	"slices"
	"time"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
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
	guests   Guests
	host     *own.Host
	copier   *application.Copier
}

// value: where mac says this computer is a Mac, this Mac, then the fleet of the machines the released Spwn runs on
// it, read only, through the door runner with the owner's environment, read by name from variable: this Mac read by
// the door itself, the machines listed by the released command line, read through installs at its place in home, the
// home the engine opened, and read inside by the system's `ssh`, read through installs too, or the one a proof put
// in the home where proved says so, never started, stopped or deleted; pages are what every part of the program shows
// on a machine.
func Replaced(runner system.Runner, installs system.Installs, home func(ctx context.Context) (string, error), variable func(name string) (string, bool), pages []contract.Page, mac, proved bool) Fleet {
	host := &replaced.Host{Runner: runner, Installs: installs, Home: home, Env: replaced.Owner(variable), Fresh: replaced.Fresh, ProvedSSH: proved}
	if mac {
		return Over(replaced.Local{Host: host}, pages)
	}
	return Over(host, pages)
}

// value: how the program runs its machines: `released`, the machines the released Spwn runs, read only, or `tart`,
// the machines this engine makes itself, in its own folder, through `core/machine/hypervisor`.
type Configured struct {
	Hypervisor string `json:"hypervisor" default:"released" help:"what runs the machines: released, the released Spwn's, read only; tart, the engine's own, only in an account whose owner made ~/.config/spwn-next/own-machines"`
}

var Section = configuration.Declare[Configured]("machines", "What runs the machines of this Mac.")

// value: the openings of the labels of the jobs the released Spwn owns, read by the adapter that alone names what it
// owns: it holds them until Spwn Next replaces it here.
var Released = slices.Clone(replaced.Labels)

// invariant: the released Spwn still holds This Mac, whatever runs the machines, until Spwn Next replaces it there,
// and every machine of a fleet the engine did not make, which `replaced` lists; a machine the engine made is its own.
func (f Fleet) Holds(name string) bool {
	return f.host == nil || name == extension.ThisMac
}

// value: whether the program was built for macOS, where this computer is a Mac unless a proof says otherwise.
const BuiltForAMac = replaced.OnAMac

// invariant: the engine makes and acts on machines of its own only where its configuration says `tart`; any other
// value, the default included, composes the released Spwn's machines, read only.
func Composes(values configuration.Values) bool {
	return configuration.Read[Configured](values).Hypervisor == "tart"
}

// value: the file the owner makes, in the folder of the program's settings in his home, in the one account whose
// engine may run machines of its own; nothing in the program ever writes it.
const Marker = ".config/" + configuration.Leaf + "/own-machines"

// value: the marker as a refusal names it, from the home.
const MarkerSaid = "~/" + Marker

// invariant: the machines of the engine's own are composed only in a home that holds the marker, a plain file read
// through the door of the home with no link followed: a home that cannot be opened and a marker not there or not read
// each refuse, in a sentence that names what to do, before anything of the hypervisor is composed. Whether the
// released Spwn's engine answers decides nothing: its machines and these never share a folder.
func Allowed(ctx context.Context, home func(ctx context.Context) (Home, error)) error {
	if home == nil {
		return contract.Unmarked.Of(MarkerSaid)
	}
	opened, err := home(ctx)
	if err != nil {
		return contract.Unmarked.Because(MarkerSaid, err)
	}
	if _, err := opened.Files.Read(ctx, Marker, markerMost); err != nil {
		return contract.Unmarked.Because(MarkerSaid, err)
	}
	return nil
}

// value: why a machine the released Spwn lists under a name this engine's words refuse is shown and never acted on.
const Unnamed = replaced.Unnamed

// value: the names the released Spwn holds on this Mac, the one source the engine's own machines and images are held
// to: the machines of this Mac its command line lists, read as `Replaced` reads them, through installs at its place
// in the home.
type Held struct {
	names replaced.Names
}

func Beside(runner system.Runner, installs system.Installs, home func(ctx context.Context) (string, error), variable func(name string) (string, bool)) Held {
	return Held{names: replaced.Names{Host: &replaced.Host{Runner: runner, Installs: installs, Home: home, Env: replaced.Owner(variable), Fresh: replaced.Fresh}}}
}

// invariant: the engine's own hypervisor, as every brick of the engine opens it, makes, fetches, renames onto and boots
// no guest under a name the released Spwn holds on this Mac, `machine.released`; a name whose holder cannot be read is
// refused, `machine.host-failed`, and nothing of it reaches the hypervisor.
func (h Held) Over(open func(ctx context.Context) (hypervisor.Hypervisor, error)) func(ctx context.Context) (hypervisor.Hypervisor, error) {
	return func(ctx context.Context) (hypervisor.Hypervisor, error) {
		guests, err := open(ctx)
		if err != nil {
			return nil, err
		}
		return replaced.Beside{Hypervisor: guests, Names: h.names}, nil
	}
}

// value: why the released Spwn holds the name on this Mac, empty when it holds none, which a brick asks before it
// deletes anything to make a guest of that name.
func (h Held) Holds(ctx context.Context, name string) (string, error) {
	return h.names.Holds(ctx, name)
}

// value: whether the released Spwn owns the effect of a command run on This Mac: a serve of its tailnet, or a job of
// its own stopped or removed; the labels and the programs are `replaced`'s alone.
func ReleasedOwns(command []string) bool {
	return replaced.Owns(command)
}

// value: the most the marker may hold; what it holds is never read.
const markerMost = 1 << 10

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
// value: with key, the public line of this Mac's device key, the one key that identifies this Mac, which a lockdown,
// and every start of a machine never locked down, puts in for `admin`, and reach, the dial of a guest's sshd at an
// address under a print, signing with that same device key; with either none, a lockdown refuses and nothing is
// dialed.
// value: with programs, the guest's own program this build ships for each system a machine runs, kept in a machine
// at each of its starts; a system it ships none for keeps whatever program its machines hold.
// value: with ssh, the files Spwn keeps for the owner's own ssh, from which `machines ssh` and `machines exec` reach
// a machine; with none, they reach none.
func Own(open func(ctx context.Context) (hypervisor.Hypervisor, error), shelf record.Shelf, clock func() time.Time, pages []contract.Page, root func(name string, made bool, run func(ctx context.Context, argv []string) (system.Ran, error)) system.RootPort, home func(ctx context.Context) (Home, error), locks func(ctx context.Context, image string) (bool, error), key func(ctx context.Context) (string, error), reach func(ctx context.Context, address, fingerprint string) (Shell, error), programs map[string]Program, ssh *SSH) Fleet {
	host := &own.Host{Open: open, Book: record.Open(own.Store, own.Document, shelf), Clock: clock, Root: root, Home: home, Unshared: Unshared, Locks: locks, Shelf: shelf, SSH: ssh}
	if key != nil && reach != nil {
		host.Keys, host.Reach = own.Keyed{Own: key, Reach: reach}, reach
	}
	var reaching *application.Reaching
	if ssh != nil {
		reaching = &application.Reaching{Pinned: host.Pinned, Address: host.Address, Spell: host.Spell, Config: ssh.Config()}
	}
	guests := Guests{Pinned: host.Pinned, Dial: host.Dial}
	fleet := over(host, pages, kept(application.Machines{Host: host, Pages: pages, Unshared: Unshared}, host.Made, guests, programs), reaching)
	fleet.made, fleet.host, fleet.guests = host.Made, host, guests
	fleet.copier.Guests = &guests
	if home != nil {
		fleet.copier.Home = func(ctx context.Context) (application.Home, error) {
			opened, err := home(ctx)
			return application.Home{Path: opened.Path, Files: opened.Files}, err
		}
	}
	return fleet
}

// value: the same fleet, whose copies read a path of this Mac that is not absolute from the folder of the project.
func (f Fleet) Reaching(project string) Fleet {
	f.copier.Project = project
	return f
}

// value: the paired Macs as the link reaches them, and a paired Mac as it knows it, which `machines unlock` and
// `machines wake` reach: a Mac, not a guest of this one.
type (
	Macs   = application.Macs
	Paired = domain.Paired
)

// value: the calls that reach a paired Mac, on any fleet: a Mac is the link's, whatever runs the machines.
func MacCalls(macs Macs) []call.Handler {
	return []call.Handler{call.Bind(contract.Unlock, macs.Unlock), call.Bind(contract.Wake, macs.Wake)}
}

// value: the files Spwn keeps for the owner's own ssh, in the folder of the program's state, and the name of the
// agent's socket there.
type SSH = own.SSH

const AgentFile = own.AgentFile

// value: whether a host key, its line `ssh-ed25519` then its key, is the one pinned for a machine of this Mac: what
// the agent of the owner's ssh asks before it signs a login; none on a fleet the engine did not make.
func (f Fleet) Pinned(ctx context.Context, line string) bool {
	return f.host != nil && f.host.PinnedKey(ctx, line)
}

// value: Spwn's own ssh files written again from the records, as the engine opens; nothing on a fleet the engine did
// not make.
func (f Fleet) Spell(ctx context.Context) error {
	if f.host == nil {
		return nil
	}
	return f.host.Spell(ctx)
}

// value: Spwn's block taken back from the owner's ssh configuration, as Spwn is uninstalled; nothing on a fleet the
// engine did not make.
func (f Fleet) Unled(ctx context.Context) error {
	if f.host == nil {
		return nil
	}
	return f.host.Unled(ctx)
}

// invariant: a machine that just started is brought to the program this build ships for its system, through the
// pin its record holds, so a start answers only once the guest runs this build's program; a system this build ships
// no program for is left as it is.
func kept(machines application.Machines, made func(ctx context.Context, name string) (bool, error), guests Guests, programs map[string]Program) func(ctx context.Context, name, system string) error {
	return func(ctx context.Context, name, system string) error {
		program, ships := programs[system]
		if !ships {
			return nil
		}
		_, err := application.Keeper{Machines: machines, Made: made, Guests: guests, Program: program}.Keep(ctx, name)
		return err
	}
}

// value: the same fleet, whose machines each carry, when they are renamed, every row these carries move: each store
// whose keys or documents name a machine, carried by the brick that keeps it. A fleet the engine did not make renames
// nothing.
func (f Fleet) Carrying(carries []record.Carry) Fleet {
	if f.host != nil {
		f.host.Carries = slices.Clone(carries)
	}
	return f
}

// value: the same fleet, whose renames, once whole, are told to what names a machine outside the memory: the machine
// each terminal chose with `use`. A fleet the engine did not make renames nothing.
func (f Fleet) Following(follow func(ctx context.Context, from, to string)) Fleet {
	if f.host != nil {
		f.host.Follow = follow
	}
	return f
}

// value: the way into the machines of this Mac under the pins their records hold; none pinned on a fleet the engine
// did not make.
func (f Fleet) Guests() Guests {
	return f.guests
}

func unpinned(context.Context, string) (string, error) { return "", nil }

func undialed(context.Context, string, string) (Shell, error) {
	return nil, errors.New("this engine dials no machine it did not make")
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
	return over(host, pages, nil, nil)
}

func over(host gateway.Host, pages []contract.Page, keep func(ctx context.Context, name, system string) error, reaching *application.Reaching) Fleet {
	machines := application.Machines{Host: host, Pages: pages, Unshared: Unshared, Keep: keep, Reaching: reaching}
	copier := &application.Copier{Machines: machines}
	return Fleet{machines: machines, made: unmade, guests: Guests{Pinned: unpinned, Dial: undialed}, copier: copier, Calls: []call.Handler{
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
		call.Bind(contract.SSH, machines.SSH),
		call.Bind(contract.Exec, machines.Exec),
		call.Bind(contract.Copy, func(ctx context.Context, in contract.CopyInput) (contract.Copied, error) {
			return copier.Copy(ctx, in)
		}),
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

// value: the names of the machines that are there and that an act may reach, in the order the host lists them; a
// machine shown with why no act reaches it is none of them.
func (f Fleet) Names(ctx context.Context) ([]string, error) {
	fleet, err := f.machines.List(ctx, contract.FleetInput{})
	if err != nil {
		return nil, err
	}
	names := []string{}
	for _, listed := range fleet.Machines {
		if listed.Refused == "" {
			names = append(names, listed.Name)
		}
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
