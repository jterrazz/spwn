package tart

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
	"slices"
	"strings"
	"time"

	"spwn.sh/core/machine/machine/internal/domain"
)

// value: the machines of this host as the `tart` program runs them. The zero value asks the `tart` of the PATH and
// looks at the fleet every second while it is watched.
type Host struct {
	Binary string
	Every  time.Duration
}

func (h Host) Machines(ctx context.Context) ([]domain.Machine, error) {
	out, err := h.run(ctx, "list", "--format", "json")
	if err != nil {
		return nil, err
	}
	var listed []struct {
		Name  string
		State string
	}
	if err := json.Unmarshal(out, &listed); err != nil {
		return nil, fmt.Errorf("tart list: %w", err)
	}
	fleet := make([]domain.Machine, len(listed))
	for i, machine := range listed {
		fleet[i] = domain.Machine{Name: machine.Name, State: domain.Stopped}
		if machine.State == "running" {
			fleet[i].State = domain.Running
		}
	}
	slices.SortFunc(fleet, func(a, b domain.Machine) int { return cmp.Compare(a.Name, b.Name) })
	return fleet, nil
}

// invariant: `tart run` lives as long as its machine, so it is left running, and Start returns once the fleet
// shows the machine up.
func (h Host) Start(ctx context.Context, name string) error {
	running := exec.Command(h.binary(), "run", "--no-graphics", name)
	if err := running.Start(); err != nil {
		return fmt.Errorf("tart run: %w", err)
	}
	go func() { _ = running.Wait() }()
	for range 100 {
		fleet, err := h.Machines(ctx)
		if err != nil {
			return err
		}
		if slices.Contains(fleet, domain.Machine{Name: name, State: domain.Running}) {
			return nil
		}
		time.Sleep(100 * time.Millisecond)
	}
	return errors.New("tart run: the machine is still not running after ten seconds")
}

func (h Host) Delete(ctx context.Context, name string) error {
	_, err := h.run(ctx, "delete", name)
	return err
}

func (h Host) Watch(ctx context.Context, changed func()) error {
	every := h.Every
	if every == 0 {
		every = time.Second
	}
	tick := time.NewTicker(every)
	defer tick.Stop()
	last, err := h.Machines(ctx)
	for err == nil {
		select {
		case <-ctx.Done():
			return nil
		case <-tick.C:
		}
		var fleet []domain.Machine
		if fleet, err = h.Machines(ctx); err == nil && !slices.Equal(fleet, last) {
			last = fleet
			changed()
		}
	}
	if ctx.Err() != nil {
		return nil
	}
	return err
}

func (h Host) Run(ctx context.Context, name string, command []string) (string, int, error) {
	var out, errs strings.Builder
	child := exec.CommandContext(ctx, h.binary(), append([]string{"exec", name}, command...)...)
	child.Stdout, child.Stderr = &out, &errs
	err := child.Run()
	var exit *exec.ExitError
	switch {
	case errors.As(err, &exit):
		return out.String() + errs.String(), exit.ExitCode(), nil
	case err != nil:
		return "", 0, fmt.Errorf("tart exec: %w", err)
	}
	return out.String() + errs.String(), 0, nil
}

func (h Host) binary() string {
	if h.Binary == "" {
		return "tart"
	}
	return h.Binary
}

func (h Host) run(ctx context.Context, args ...string) ([]byte, error) {
	out, err := exec.CommandContext(ctx, h.binary(), args...).Output()
	var exit *exec.ExitError
	switch {
	case errors.As(err, &exit):
		return nil, fmt.Errorf("tart %s: %s", args[0], strings.TrimSpace(string(exit.Stderr)))
	case err != nil:
		return nil, fmt.Errorf("tart %s: %w", args[0], err)
	}
	return out, nil
}
