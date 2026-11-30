package gateway

import (
	"context"

	"spwn.sh/core/machine/machine/internal/domain"
)

// value: what runs the machines of this host, whatever the technology.
type Host interface {
	// invariant: the fleet is answered in the order of the names.
	Machines(ctx context.Context) ([]domain.Machine, error)
	// invariant: it returns once the machine is running.
	Start(ctx context.Context, name string) error
	// invariant: it returns once the machine is stopped, its disk kept.
	Stop(ctx context.Context, name string) error
	// invariant: it returns once the machine is made from the image, stopped, of the size ordered and kept or a
	// throwaway as ordered; a name taken is `contract.Taken`, an image that is not there `contract.NoImage`, a disk
	// under the image's `contract.SmallDisk`.
	Create(ctx context.Context, order domain.Order) error
	// invariant: a stopped machine is given the size it is told, what is zero left as it is; a running one is refused,
	// `contract.Running`, and never stopped for it.
	Resize(ctx context.Context, name string, size domain.Size) error
	// invariant: a running machine is refused, `contract.Running`, and never stopped for it.
	Delete(ctx context.Context, name string) error
	// invariant: a stopped machine takes the new name with everything the host keeps of it, or keeps its old name
	// whole: a running one is refused, `contract.Running`, and never stopped for it; a name the host holds is
	// `contract.Taken`.
	Rename(ctx context.Context, from, to string) error
	// invariant: changed is called each time the fleet may have changed; Watch returns nil when the context is done
	// or the host has nothing more to say.
	Watch(ctx context.Context, changed func()) error
	// invariant: a command that ran and failed is an answer, with its exit status; an error is a command that could
	// not run.
	Run(ctx context.Context, name string, command []string) (output string, exit int, err error)
	// invariant: the console of a machine is what its last run wrote on it, then what ran it said of that run, each
	// at most lines long, zero being all; it changes nothing. A machine that never ran has none.
	Console(ctx context.Context, name string, lines int) ([]string, error)
}
