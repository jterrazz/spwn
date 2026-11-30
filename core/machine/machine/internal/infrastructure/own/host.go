package own

import (
	"context"
	"errors"
	"time"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	hypervisor "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: how often a watch looks at the fleet.
const every = time.Second

// value: the machines the engine made on this Mac, run by the hypervisor it is handed, each known by its record in
// the engine's memory. The hypervisor is opened at the first call that needs it, and a hypervisor that cannot be
// opened fails every call with its cause.
type Host struct {
	Open  func(ctx context.Context) (hypervisor.Hypervisor, error)
	Book  record.Book[Record]
	Clock func() time.Time
}

// invariant: the fleet is the guests that hold a record: a guest of the folder with no record was made by hand and
// is never listed, and a record whose guest is gone is not listed either.
func (h *Host) Machines(ctx context.Context) ([]domain.Machine, error) {
	opened, err := h.Open(ctx)
	if err != nil {
		return nil, err
	}
	guests, err := opened.Guests(ctx)
	if err != nil {
		return nil, err
	}
	records, _, err := h.Book.List(ctx)
	if err != nil {
		return nil, err
	}
	made := map[string]Record{}
	for _, entry := range records {
		made[entry.Key] = entry.Document
	}
	fleet := []domain.Machine{}
	for _, guest := range guests {
		kept, ours := made[guest.Name]
		if !ours {
			continue
		}
		state := domain.Stopped
		if guest.Running {
			state = domain.Running
		}
		system := kept.System
		if system == unread {
			system = domain.MacOS
		}
		fleet = append(fleet, domain.Machine{Name: guest.Name, State: state, System: system})
	}
	return fleet, nil
}

// invariant: a machine is started behind the Mac: a start onto the network takes the lockdown its image declares,
// which no image of this build declares yet.
func (h *Host) Start(ctx context.Context, name string) error {
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	return opened.Start(ctx, name, hypervisor.Behind, nil)
}

func (h *Host) Stop(ctx context.Context, name string) error {
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	return opened.Stop(ctx, name)
}

// invariant: the record that says Spwn made the machine is written before the guest is made, so no guest of the
// engine's making is ever left without one; a make that fails takes its record back. A name a guest or a record holds
// is taken, and nothing is made over it.
func (h *Host) Create(ctx context.Context, name, image string) error {
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	guests, err := opened.Guests(ctx)
	if err != nil {
		return err
	}
	for _, guest := range guests {
		if guest.Name == name {
			return contract.Taken.Of(name)
		}
	}
	err = h.Book.Amend(ctx, name, func(_ Record, found bool) ([]byte, error) {
		if found {
			return nil, contract.Taken.Of(name)
		}
		return Written(Record{Name: name, Image: image, System: unread, Made: h.Clock().UTC().Format(time.RFC3339)})
	})
	if err != nil {
		return err
	}
	made, err := opened.Create(ctx, name, image)
	if err != nil {
		if forgot := h.Book.Delete(context.WithoutCancel(ctx), name); forgot != nil {
			return errors.Join(refused(name, image, err), forgot)
		}
		return refused(name, image, err)
	}
	return h.Book.Amend(ctx, name, func(kept Record, _ bool) ([]byte, error) {
		kept.System = string(made.System)
		return Written(kept)
	})
}

func refused(name, image string, err error) error {
	switch {
	case is(err, hypervisor.Taken):
		return contract.Taken.Of(name)
	case is(err, hypervisor.Missing):
		return contract.NoImage.Of(image)
	}
	return err
}

// invariant: a running machine is not deleted; a machine deleted loses its record only once its guest is gone, so a
// delete that fails leaves the machine known as Spwn's.
func (h *Host) Delete(ctx context.Context, name string) error {
	fleet, err := h.Machines(ctx)
	if err != nil {
		return err
	}
	machine, err := domain.Find(fleet, name)
	if err != nil {
		return err
	}
	if err := domain.Deletable(machine); err != nil {
		return err
	}
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	if err := opened.Delete(ctx, name); err != nil {
		if is(err, hypervisor.Running) {
			return contract.Running.Of(name)
		}
		return err
	}
	return h.Book.Delete(ctx, name)
}

func (h *Host) Watch(ctx context.Context, changed func()) error {
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			changed()
		}
	}
}

func (h *Host) Run(ctx context.Context, name string, command []string) (string, int, error) {
	opened, err := h.Open(ctx)
	if err != nil {
		return "", 0, err
	}
	ran, err := opened.Exec(ctx, name, command)
	return ran.Output, ran.Exit, err
}

// value: whether the engine of this Mac made the machine of that name: its record is in the engine's memory.
func (h *Host) Made(ctx context.Context, name string) (bool, error) {
	_, found, err := h.Book.Get(ctx, name)
	return found, err
}

func is(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}
