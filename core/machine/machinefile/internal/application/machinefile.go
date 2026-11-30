package application

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/core/machine/machinefile/internal/application/gateway"
	"spwn.sh/core/machine/machinefile/internal/domain"
)

type Machinefiles struct {
	Files gateway.Files
	// invariant: a key is found by its name among the keys the program was given, and no name is written in this
	// brick.
	Keys []extension.Key
	Root gateway.Root
}

type planned struct {
	key  string
	step extension.Step
}

func (f Machinefiles) Plan(ctx context.Context, machine extension.Machine, in contract.FileInput) (contract.Plan, error) {
	steps, err := f.plan(ctx, machine, in.Named())
	if err != nil {
		return contract.Plan{}, err
	}
	plan := contract.Plan{Machine: machine.Name(), File: in.Named(), Steps: make([]contract.Step, len(steps))}
	for i, p := range steps {
		plan.Steps[i] = contract.Step{Key: p.key, Does: p.step.Does(), Run: strings.Join(p.step.Run(), " "), Root: p.step.Root()}
	}
	return plan, nil
}

// invariant: what is applied is what the plan says now, in its order; the first step that does not succeed stops
// the rest. A machine that follows a file is given that file alone, and nothing is read of another. A plan with admin
// steps names them all and asks for the rights once, before its first step: refused, no step runs. Its admin steps
// run through the one port of root, and the rights are given back when it ends, however it ends.
func (f Machinefiles) Apply(ctx context.Context, machine extension.Machine, in contract.FileInput) (applied contract.Applied, err error) {
	followed, err := extension.HistoryOf[contract.Followed](ctx, machine, contract.Follows)
	if err != nil {
		return contract.Applied{}, err
	}
	for _, last := range followed {
		if last.File != in.Named() {
			return contract.Applied{}, contract.FollowsAnother.Of(last.File)
		}
	}
	steps, err := f.plan(ctx, machine, in.Named())
	if err != nil {
		return contract.Applied{}, err
	}
	authorized, err := f.authorize(ctx, machine, steps)
	if err != nil {
		return contract.Applied{}, err
	}
	if authorized != nil {
		defer func() {
			if ended := authorized.End(ctx); ended != nil && err == nil {
				applied, err = contract.Applied{}, contract.RootKept.Because(machine.Name(), ended)
			}
		}()
	}
	applied = contract.Applied{Machine: machine.Name(), File: in.Named(), Steps: make([]contract.Done, 0, len(steps))}
	for _, p := range steps {
		ran, err := f.run(ctx, machine, authorized, p.step)
		switch {
		case err != nil:
			return contract.Applied{}, contract.StepFailed.Because(p.key+": "+p.step.Does(), err)
		case ran.Exit != 0:
			return contract.Applied{}, contract.StepFailed.Of(fmt.Sprintf("%s: %s (exit %d)", p.key, p.step.Does(), ran.Exit))
		}
		applied.Steps = append(applied.Steps, contract.Done{Key: p.key, Does: p.step.Does(), Output: strings.TrimSpace(ran.Output)})
	}
	return applied, nil
}

// invariant: a plan with no admin step asks nothing; one with some names each, in its order, with its exact command,
// to the port of the machine, which is asked once.
func (f Machinefiles) authorize(ctx context.Context, machine extension.Machine, steps []planned) (system.Authorized, error) {
	var admin []system.Admin
	for _, p := range steps {
		if !p.step.Root() {
			continue
		}
		if len(p.step.Run()) == 0 {
			return nil, contract.RootRefused.Of(p.key + ": " + p.step.Does())
		}
		admin = append(admin, system.Admin{Does: p.key + ": " + p.step.Does(), Command: command(p.step)})
	}
	if len(admin) == 0 {
		return nil, nil
	}
	if f.Root == nil {
		return nil, contract.RootRefused.Of(machine.Name())
	}
	root, err := f.Root(ctx, machine)
	if err != nil {
		return nil, contract.RootRefused.Because(machine.Name(), err)
	}
	authorized, err := root.Authorize(ctx, admin)
	if err != nil {
		return nil, contract.RootRefused.Because(machine.Name(), err)
	}
	return authorized, nil
}

func (f Machinefiles) run(ctx context.Context, machine extension.Machine, authorized system.Authorized, step extension.Step) (extension.Ran, error) {
	if !step.Root() {
		return machine.Run(ctx, step.Run()...)
	}
	ran, err := authorized.Run(ctx, command(step))
	return extension.Ran{Output: ran.Output, Exit: ran.Exit}, err
}

func command(step extension.Step) system.Command {
	run := step.Run()
	return system.Command{Program: run[0], Args: run[1:]}
}

// invariant: what a machine declares under a key is read from the file it follows, the last one applied to it; a
// machine that follows none declares nothing, and a file it follows that is not there or is no document of keys is
// refused, as a plan of it is.
func (f Machinefiles) Declared(ctx context.Context, machine extension.Machine, key string) (string, json.RawMessage, bool, error) {
	followed, err := extension.HistoryOf[contract.Followed](ctx, machine, contract.Follows)
	if err != nil || len(followed) == 0 {
		return "", nil, false, err
	}
	file := followed[len(followed)-1].File
	declared, err := f.read(ctx, file)
	if err != nil {
		return file, nil, true, err
	}
	return file, declared[key], true, nil
}

// invariant: a file is read below the project's folder alone: one the folder does not give is refused with the
// door's reason, never read some other way.
func (f Machinefiles) read(ctx context.Context, file string) (map[string]json.RawMessage, error) {
	declared, found, err := f.Files.Read(ctx, file)
	var refused *failure.Error
	switch {
	case !found && err == nil:
		return nil, contract.NoFile.Of(file)
	case errors.As(err, &refused) && refused.Mode.Code == contract.Unreadable.Code:
		return nil, err
	case err != nil:
		return nil, contract.BadFile.Because(file, err)
	}
	return declared, nil
}

func (f Machinefiles) plan(ctx context.Context, machine extension.Machine, file string) ([]planned, error) {
	declared, err := f.read(ctx, file)
	if err != nil {
		return nil, err
	}
	owners := map[string]extension.Key{}
	for _, key := range f.Keys {
		owners[key.Name] = key
	}
	keys, err := domain.Ordered(slices.Collect(maps.Keys(declared)), slices.Collect(maps.Keys(owners)))
	if err != nil {
		return nil, err
	}
	var steps []planned
	for _, key := range keys {
		asked, err := owners[key].Plan(ctx, machine, declared[key])
		if err != nil {
			return nil, contract.KeyRefused.Because(key, err)
		}
		for _, step := range asked {
			steps = append(steps, planned{key: key, step: step})
		}
	}
	return steps, nil
}
