package gateway

import (
	"context"
	"time"

	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/domain"
)

// value: the technology that runs guests on this Mac, as the brick asks it: one adapter each.
type Technology interface {
	// value: the guests there are, sorted by name.
	Guests(ctx context.Context) ([]contract.Guest, error)
	// invariant: Boot returns once the guest runs behind the Mac, its run left going. A guest that is not there is
	// `contract.Missing`.
	// Each share is handed to the run under its tag, and its console is written where Console reads it.
	Boot(ctx context.Context, name string, shares []contract.Share) error
	// invariant: Bridge boots the guest onto the network through the interface it is given, and takes the proof of its
	// lockdown to do it: a boot onto the network cannot be asked without one.
	Bridge(ctx context.Context, name, onto string, proof domain.Proof, shares []contract.Share) error
	// invariant: Fetch makes a stopped guest from an image of a registry, a source already held pinned by its digest,
	// and reads the system the new guest runs; a name a guest holds is `contract.Taken`.
	Fetch(ctx context.Context, name, source string) (contract.Made, error)
	// value: what the guest wrote on its serial console in its last run, then what the hypervisor said of that run.
	Console(ctx context.Context, name string) (console, said string, err error)
	// value: the address the guest leased on the network it runs on, waited for at most wait; empty when it leased none.
	Address(ctx context.Context, name string, network contract.Network, wait time.Duration) (string, error)
	// invariant: Stop asks the run to end; whether it ended is what Guests says after it.
	Stop(ctx context.Context, name string) error
	// invariant: Create makes a stopped guest from another under a name no guest holds, and reads the system the new
	// guest runs; a name a guest holds is `contract.Taken`, a source that is not there `contract.Missing`.
	Create(ctx context.Context, name, from string) (contract.Made, error)
	// invariant: Delete removes a stopped guest; one that runs is refused. A guest that is not there is `contract.Missing`.
	Delete(ctx context.Context, name string) error
	// invariant: Rename gives a stopped guest a name no guest holds, its console going with it; one that runs is
	// refused, `contract.Running`, a name a guest holds is `contract.Taken`, and a guest that is not there
	// `contract.Missing`.
	Rename(ctx context.Context, from, to string) error
	// invariant: Resize gives a stopped guest the size it is told, what is zero left as it is; one that runs is refused.
	// A guest that is not there is `contract.Missing`.
	Resize(ctx context.Context, name string, size contract.Size) error
	// invariant: Exec runs a command in a running guest; a guest that is not there is `contract.Missing`.
	Exec(ctx context.Context, name string, command []string) (contract.Ran, error)
	// value: the Mac's default network interface, empty when it has none.
	Interface(ctx context.Context) (string, error)
}
