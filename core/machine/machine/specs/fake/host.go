package fake

import (
	"cmp"
	"context"
	"slices"
	"strings"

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

func (h *Host) Create(_ context.Context, name, image string) error {
	if slices.ContainsFunc(h.fleet, func(machine domain.Machine) bool { return machine.Name == name }) {
		return contract.Taken.Of(name)
	}
	if h.Images != nil && !slices.Contains(h.Images, image) {
		return contract.NoImage.Of(image)
	}
	h.set(domain.Machine{Name: name, State: domain.Stopped})
	return nil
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
