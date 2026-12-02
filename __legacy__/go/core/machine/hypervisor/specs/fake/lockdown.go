package fake

import (
	"context"
	"errors"
	"slices"
	"sync"

	"spwn.sh/core/machine/hypervisor/contract"
)

// value: how a fake lockdown ends: its marker read back, run with no marker left, or cut before it locked.
type Outcome int

const (
	Locks Outcome = iota
	Unmarked
	Cut
)

// value: a lockdown held in memory, which ends as it was told and says each address it was run at.
type Lockdown struct {
	Ends  Outcome
	mu    sync.Mutex
	asked []string
}

func (l *Lockdown) Lock(_ context.Context, guest, address string) (contract.Marker, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.asked = append(l.asked, guest+" at "+address)
	switch l.Ends {
	case Cut:
		return contract.Marker{}, errors.New("the dial was cut before the lockdown ended")
	case Unmarked:
		return contract.Marker{}, nil
	}
	return contract.Marker{Read: true}, nil
}

func (l *Lockdown) Asked() []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return slices.Clone(l.asked)
}
