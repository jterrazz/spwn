package application

import (
	"context"
	"errors"
	"slices"
	"sync"
	"time"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/application/gateway"
	"spwn.sh/core/machine/hypervisor/internal/domain"
)

// value: how long a guest behind the Mac is given to lease its address, how long a run an engine finds is given on
// each network, and how many times a stop is asked before the guest is said still running.
const (
	leaseWait = 2 * time.Minute
	foundWait = 5 * time.Second
	stopTries = 3
)

// value: the guests of this Mac as the engine runs them, and the proofs of lockdown it read, held in its memory alone.
type Hypervisor struct {
	Technology gateway.Technology
	mu         sync.Mutex
	runs       map[string]uint64
	proofs     map[string]domain.Proof
}

func (h *Hypervisor) Guests(ctx context.Context) ([]contract.Guest, error) {
	return h.Technology.Guests(ctx)
}

// invariant: every start onto the network runs behind the Mac first, its lockdown run and its marker read on THAT
// run, and the proof it gives is taken by the boot onto the network that follows, or dropped: a proof outlives no
// start, so a refused boot onto the network leaves none, and the next start runs behind the Mac again.
func (h *Hypervisor) Start(ctx context.Context, name string, network contract.Network, lockdown contract.Lockdown, shares []contract.Share) error {
	if err := domain.Shared(name, shares); err != nil {
		return err
	}
	if network == contract.Behind {
		h.drop(name)
		return booted(name, h.Technology.Boot(ctx, name, shares))
	}
	if lockdown == nil {
		return contract.Unguarded.Of(name)
	}
	onto, err := h.Technology.Interface(ctx)
	if err != nil {
		return contract.Unbridged.Because(name, err)
	}
	if onto == "" {
		return contract.Unbridged.Of(name)
	}
	run := h.next(name)
	if err := booted(name, h.Technology.Boot(ctx, name, nil)); err != nil {
		return err
	}
	address, err := h.Technology.Address(ctx, name, contract.Behind, leaseWait)
	if err != nil || address == "" {
		return h.cut(ctx, name, contract.Unaddressed.Because(name, err))
	}
	marker, err := lockdown.Lock(ctx, name, address)
	if err != nil {
		return h.cut(ctx, name, contract.Unlocked.Because(name, err))
	}
	proof, proved := domain.Proved(name, run, marker)
	if !proved {
		return h.cut(ctx, name, contract.Unlocked.Of(name+": the dial read no marker of its lockdown"))
	}
	h.keep(name, proof)
	if err := h.halt(ctx, name); err != nil {
		h.drop(name)
		return err
	}
	return h.onNetwork(ctx, name, onto, run, shares)
}

// invariant: the run behind the Mac that reads the lockdown is handed no share: a folder of the Mac reaches a guest
// only once it is read locked down.
func (h *Hypervisor) onNetwork(ctx context.Context, name, onto string, run uint64, shares []contract.Share) error {
	proof, held := h.take(name)
	if !held || !proof.Of(name, run) {
		return contract.Unlocked.Of(name + ": no proof of its lockdown is held for this start")
	}
	return booted(name, h.Technology.Bridge(ctx, name, onto, proof, shares))
}

// invariant: a source not pinned by its digest is refused before the technology is asked anything, and a guest
// fetched under a name holds no proof.
func (h *Hypervisor) Fetch(ctx context.Context, name, source string) (contract.Made, error) {
	if !domain.Pinned(source) {
		return contract.Made{}, contract.Unpinned.Of(source)
	}
	h.drop(name)
	return h.Technology.Fetch(ctx, name, source)
}

func (h *Hypervisor) Console(ctx context.Context, name string, lines int) ([]string, error) {
	console, said, err := h.Technology.Console(ctx, name)
	if err != nil {
		return nil, err
	}
	return append(domain.Meaningful(console, lines), domain.Meaningful(said, lines)...), nil
}

// invariant: a stop drops any proof the guest holds, is asked again while the guest still runs, and is said done
// only once the hypervisor lists the guest stopped.
func (h *Hypervisor) Stop(ctx context.Context, name string) error {
	h.drop(name)
	return h.halt(ctx, name)
}

// invariant: a guest made under a name holds no proof, whatever a guest of that name once held.
func (h *Hypervisor) Create(ctx context.Context, name, from string) (contract.Made, error) {
	h.drop(name)
	return h.Technology.Create(ctx, name, from)
}

// invariant: a guest deleted holds no proof, so a guest made again under its name is locked again.
func (h *Hypervisor) Delete(ctx context.Context, name string) error {
	h.drop(name)
	return h.Technology.Delete(ctx, name)
}

// invariant: a guest renamed holds no proof, under the name it leaves or the one it takes, so it is locked again at
// its next start onto the network.
func (h *Hypervisor) Rename(ctx context.Context, from, to string) error {
	h.drop(from)
	h.drop(to)
	return h.Technology.Rename(ctx, from, to)
}

func (h *Hypervisor) Resize(ctx context.Context, name string, size contract.Size) error {
	return h.Technology.Resize(ctx, name, size)
}

func (h *Hypervisor) Exec(ctx context.Context, name string, command []string) (contract.Ran, error) {
	return h.Technology.Exec(ctx, name, command)
}

func (h *Hypervisor) Located(ctx context.Context, name string) (string, error) {
	for _, network := range []contract.Network{contract.Bridged, contract.Behind} {
		found, err := h.Technology.Address(ctx, name, network, foundWait)
		if err != nil || found != "" {
			return found, err
		}
	}
	return "", nil
}

func (h *Hypervisor) halt(ctx context.Context, name string) error {
	var asked error
	for range stopTries {
		asked = h.Technology.Stop(ctx, name)
		running, err := h.running(ctx, name)
		if err != nil {
			return err
		}
		if !running {
			return nil
		}
	}
	return contract.Unstopped.Because(name, asked)
}

// invariant: a guest that may be on the network unlocked is cut: stopped at once, and what is told is why; a cut that
// leaves it running says so instead.
func (h *Hypervisor) cut(ctx context.Context, name string, why *failure.Error) error {
	if err := h.Stop(context.WithoutCancel(ctx), name); err != nil {
		return contract.Unstopped.Because(name+": "+why.Error(), err)
	}
	return why
}

func (h *Hypervisor) Opened(ctx context.Context, onNetwork []string, lockdown contract.Lockdown) ([]contract.Stopped, error) {
	guests, err := h.Technology.Guests(ctx)
	if err != nil {
		return nil, err
	}
	var stopped []contract.Stopped
	for _, guest := range guests {
		if !guest.Running || !slices.Contains(onNetwork, guest.Name) {
			continue
		}
		why := h.read(ctx, guest.Name, lockdown)
		if why == "" {
			continue
		}
		if err := h.Stop(context.WithoutCancel(ctx), guest.Name); err != nil {
			return stopped, err
		}
		stopped = append(stopped, contract.Stopped{Name: guest.Name, Cause: why})
	}
	return stopped, nil
}

// value: why a run an engine found is not read locked down, empty when its lockdown's marker was read on it.
func (h *Hypervisor) read(ctx context.Context, name string, lockdown contract.Lockdown) string {
	if lockdown == nil {
		return "it runs asked onto the network, and no lockdown is there to read it"
	}
	var address string
	for _, network := range []contract.Network{contract.Bridged, contract.Behind} {
		if found, err := h.Technology.Address(ctx, name, network, foundWait); err == nil && found != "" {
			address = found
			break
		}
	}
	if address == "" {
		return "it runs asked onto the network, and no address of it was found to read its lockdown at"
	}
	marker, err := lockdown.Lock(ctx, name, address)
	if err != nil || !marker.Read {
		return "it runs asked onto the network, and its lockdown's marker was not read on it"
	}
	return ""
}

func (h *Hypervisor) running(ctx context.Context, name string) (bool, error) {
	guests, err := h.Technology.Guests(ctx)
	if err != nil {
		return false, err
	}
	at := slices.IndexFunc(guests, func(g contract.Guest) bool { return g.Name == name })
	if at < 0 {
		return false, contract.Missing.Of(name)
	}
	return guests[at].Running, nil
}

func booted(name string, err error) error {
	var said *failure.Error
	switch {
	case err == nil:
		return nil
	case errors.As(err, &said):
		return said
	}
	return contract.Unbooted.Because(name, err)
}

func (h *Hypervisor) next(name string) uint64 {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.runs == nil {
		h.runs = map[string]uint64{}
	}
	delete(h.proofs, name)
	h.runs[name]++
	return h.runs[name]
}

func (h *Hypervisor) keep(name string, proof domain.Proof) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.proofs == nil {
		h.proofs = map[string]domain.Proof{}
	}
	h.proofs[name] = proof
}

func (h *Hypervisor) take(name string) (domain.Proof, bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	proof, held := h.proofs[name]
	delete(h.proofs, name)
	return proof, held
}

func (h *Hypervisor) drop(name string) {
	h.take(name)
}
