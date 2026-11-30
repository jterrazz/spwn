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
	// invariant: it returns once the machine is made from the image, stopped; a name taken is `contract.Taken`, an image
	// that is not there `contract.NoImage`.
	Create(ctx context.Context, name, image string) error
	// invariant: a running machine is refused, `contract.Running`, and never stopped for it.
	Delete(ctx context.Context, name string) error
	// invariant: changed is called each time the fleet may have changed; Watch returns nil when the context is done
	// or the host has nothing more to say.
	Watch(ctx context.Context, changed func()) error
	// invariant: a command that ran and failed is an answer, with its exit status; an error is a command that could
	// not run.
	Run(ctx context.Context, name string, command []string) (output string, exit int, err error)
}
