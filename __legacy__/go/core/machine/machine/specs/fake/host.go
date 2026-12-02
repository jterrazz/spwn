package fake

import (
	"cmp"
	"context"
	"slices"
	"strings"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
)

type ran struct {
	output string
	exit   int
}

// value: a host held in memory. Changes are what happens to the fleet while it is watched, one notice each.
type Host struct {
	fleet   []domain.Machine
	says    map[string]ran
	Changes []domain.Machine
	// value: the images a machine is made from; none is any image at all.
	Images []string
	// value: the disk of every image, in gigabytes.
	Disk int
	// value: the console of each machine, by name, line by line.
	Consoles map[string][]string
	// value: the machines whose start is not read locked down, which stay stopped.
	Unlocked []string
	// value: the machines whose start fails in a mode of the brick, by name, and stay stopped.
	Fails map[string]failure.Mode
}

func New(fleet ...domain.Machine) *Host {
	return &Host{fleet: fleet, says: map[string]ran{}}
}

// invariant: a command the host was not told answers exit 127, as a shell does for a program it does not have.
func (h *Host) Says(output string, exit int, command ...string) *Host {
	h.says[strings.Join(command, " ")] = ran{output, exit}
	return h
}

func (h *Host) Run(_ context.Context, _ string, command []string) (string, int, error) {
	if said, told := h.says[strings.Join(command, " ")]; told {
		return said.output, said.exit, nil
	}
	return "", 127, nil
}

func (h *Host) Machines(context.Context) ([]domain.Machine, error) {
	fleet := slices.Clone(h.fleet)
	slices.SortFunc(fleet, func(a, b domain.Machine) int { return cmp.Compare(a.Name, b.Name) })
	return fleet, nil
}

func (h *Host) Start(_ context.Context, name string) error {
	if slices.Contains(h.Unlocked, name) {
		return contract.Unlocked.Of(name)
	}
	if mode, fails := h.Fails[name]; fails {
		return mode.Of(name)
	}
	h.set(domain.Machine{Name: name, State: domain.Running})
	return nil
}

func (h *Host) Stop(_ context.Context, name string) error {
	h.set(domain.Machine{Name: name, State: domain.Stopped})
	return nil
}

func (h *Host) Delete(_ context.Context, name string) error {
	if slices.ContainsFunc(h.fleet, func(machine domain.Machine) bool { return machine.Name == name && machine.State == domain.Running }) {
		return contract.Running.Of(name)
	}
	h.fleet = slices.DeleteFunc(h.fleet, func(machine domain.Machine) bool { return machine.Name == name })
	return nil
}

// invariant: a machine is made with the disk its order gives, else the one of the image, Disk.
func (h *Host) Create(_ context.Context, order domain.Order) error {
	if slices.ContainsFunc(h.fleet, func(machine domain.Machine) bool { return machine.Name == order.Name }) {
		return contract.Taken.Of(order.Name)
	}
	if h.Images != nil && !slices.Contains(h.Images, order.Image) {
		return contract.NoImage.Of(order.Image)
	}
	disk, err := domain.Disk(order.Name, "", h.Disk, order.Size.Disk)
	if err != nil {
		return err
	}
	h.fleet = append(h.fleet, domain.Machine{Name: order.Name, State: domain.Stopped, Disk: cmp.Or(disk, h.Disk), Ephemeral: order.Ephemeral})
	return nil
}

func (h *Host) Resize(_ context.Context, name string, size domain.Size) error {
	for i, machine := range h.fleet {
		switch {
		case machine.Name != name:
		case machine.State == domain.Running:
			return contract.Running.Of(name)
		default:
			h.fleet[i].Disk = cmp.Or(size.Disk, machine.Disk)
			return nil
		}
	}
	return contract.NoMachine.Of(name)
}

func (h *Host) Rename(_ context.Context, from, to string) error {
	at := slices.IndexFunc(h.fleet, func(machine domain.Machine) bool { return machine.Name == from })
	switch {
	case at < 0:
		return contract.NoMachine.Of(from)
	case h.fleet[at].State == domain.Running:
		return contract.Running.Of(from)
	case slices.ContainsFunc(h.fleet, func(machine domain.Machine) bool { return machine.Name == to }):
		return contract.Taken.Of(to)
	}
	h.fleet[at].Name = to
	if console, held := h.Consoles[from]; held {
		h.Consoles[to] = console
		delete(h.Consoles, from)
	}
	return nil
}

// invariant: the console is the last lines of what Consoles holds for the machine, zero being all.
func (h *Host) Console(_ context.Context, name string, lines int) ([]string, error) {
	written := h.Consoles[name]
	if lines > 0 && len(written) > lines {
		written = written[len(written)-lines:]
	}
	return slices.Clone(written), nil
}

func (h *Host) Watch(ctx context.Context, changed func()) error {
	for _, change := range h.Changes {
		if ctx.Err() != nil {
			break
		}
		h.set(change)
		changed()
	}
	return nil
}

func (h *Host) set(change domain.Machine) {
	for i, machine := range h.fleet {
		if machine.Name == change.Name {
			h.fleet[i].State = change.State
			return
		}
	}
	h.fleet = append(h.fleet, change)
}
