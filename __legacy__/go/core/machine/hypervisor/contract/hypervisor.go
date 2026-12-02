package contract

import "context"

// value: where a run of a guest is: behind the Mac, on a network of the Mac's own that reaches nothing else of the
// house, or bridged onto the network the Mac is on, where every device of the house reaches it.
type Network int

const (
	Behind Network = iota
	Bridged
)

// value: a guest as its hypervisor says it is now: its name, whether it runs, and the size of its disk in gigabytes,
// zero when the hypervisor said none.
type Guest struct {
	Name    string
	Running bool
	Disk    int
}

// value: what a guest is given to run: processors, memory in megabytes and disk in gigabytes; zero leaves each as it
// is.
type Size struct {
	CPUs   int
	Memory int
	Disk   int
}

// value: what a dial into a guest read of its lockdown, on the run it dialed: `Read` is true only when the marker the
// lockdown leaves was read back there, by the key of this Mac.
type Marker struct {
	Read bool
}

// value: the lockdown of a guest, run by the one who holds its key: it is run on the guest at its address, then its
// marker is read back on that same run.
type Lockdown interface {
	Lock(ctx context.Context, guest, address string) (Marker, error)
}

// value: what runs the guests of this Mac, for the bricks above it.
type Hypervisor interface {
	// value: the guests there are, by name.
	Guests(ctx context.Context) ([]Guest, error)
	// invariant: a start behind the Mac boots the guest at once. A start onto the network boots it behind the Mac
	// first, has the lockdown run and its marker read on that run, stops it, and only then boots it bridged; nothing
	// else lets a guest onto the network, and no guest is booted there with no lockdown to run.
	// Each share is a folder of the Mac the run is handed under its tag; a share that is no absolute clean path, or
	// holds a word `tart` reads as its own, is refused before anything boots.
	Start(ctx context.Context, name string, network Network, lockdown Lockdown, shares []Share) error
	// invariant: a guest is said stopped once its hypervisor says it no longer runs, and never on a stop that failed.
	Stop(ctx context.Context, name string) error
	// invariant: a create makes a stopped guest from another, its image, under a name no guest holds, and says the
	// system it runs as the hypervisor wrote it; a name a guest holds is `Taken`, and nothing is made over it.
	Create(ctx context.Context, name, from string) (Made, error)
	// invariant: a fetch makes a stopped guest from an image of a registry, named by its digest and never by a tag
	// that moves: a source that is not `<repository>@sha256:<64 hex>` is `Unpinned`, and nothing runs. A name a guest
	// holds is `Taken`, and nothing is made over it.
	Fetch(ctx context.Context, name, source string) (Made, error)
	// invariant: the console of a guest is the last meaningful lines of what it wrote on its serial console in its
	// last run, then the last of what its hypervisor said of that run, each at most lines long, zero being all; the
	// escapes of a terminal are left out. A guest that never ran here has none.
	Console(ctx context.Context, name string, lines int) ([]string, error)
	// invariant: a delete removes a stopped guest and its disk; a guest that runs is refused, never stopped for it.
	Delete(ctx context.Context, name string) error
	// invariant: a rename gives a stopped guest another name no guest holds, its disk, its console and its size kept;
	// a guest that runs is refused, `Running`, and never stopped for it; a name a guest holds is `Taken`, and nothing
	// is renamed. A guest renamed holds no proof, under either name.
	Rename(ctx context.Context, from, to string) error
	// invariant: a resize gives a stopped guest the size it is told, what is zero left as it is; a guest that runs is
	// refused, never stopped for it.
	Resize(ctx context.Context, name string, size Size) error
	// invariant: a command that ran in the guest and failed is an answer, with its exit status; an error is a command
	// that could not run there.
	Exec(ctx context.Context, name string, command []string) (Ran, error)
	// invariant: the address a guest that runs is reached at: on the network when it runs there, else behind the Mac;
	// empty when it leased none there. It proves nothing of who answers at it: the dial does, by the pinned host key.
	Located(ctx context.Context, name string) (string, error)
	// invariant: the first act of an engine, before it serves: a guest that runs and is asked onto the network is read
	// again by its lockdown, and stopped when it is not read locked down; no guest is booted by it.
	Opened(ctx context.Context, onNetwork []string, lockdown Lockdown) ([]Stopped, error)
}

// value: what a command run in a guest printed, and the status it ended with.
type Ran struct {
	Output string
	Exit   int
}

// value: the system a guest runs: macOS or Linux.
type System string

const (
	MacOS System = "macos"
	Linux System = "linux"
)

// value: what a create made: a guest, stopped, of this system.
type Made struct {
	System System
}

// value: a folder of the Mac shared into a guest for one run: its absolute path, the tag the guest mounts it by, and
// whether the guest may only read it.
type Share struct {
	Folder   string
	Tag      string
	ReadOnly bool
}

// value: a guest an engine stopped as it opened, and why.
type Stopped struct {
	Name  string
	Cause string
}
