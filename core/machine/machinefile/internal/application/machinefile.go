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

// value: one key of the file, in the order of the plan, with the steps its owner answered for it.
type keyed struct {
	key   string
	steps []extension.Step
}

func (f Machinefiles) Plan(ctx context.Context, machine extension.Machine, in contract.FileInput) (contract.Plan, error) {
	file, err := f.resolve(ctx, machine, in.Machinefile)
	if err != nil {
		return contract.Plan{}, err
	}
	keys, err := f.plan(ctx, machine, file)
	if err != nil {
		return contract.Plan{}, err
	}
	steps := shown(flat(keys))
	return contract.Plan{Machine: machine.Name(), File: file, Steps: steps, Digest: domain.Digest(machine.Name(), file, steps)}, nil
}

// invariant: what is applied is the plan a person was shown, in its order; the first step that does not succeed stops
// the rest. A machine that follows a file is given that file alone, and nothing is read of another. The plan is read
// first: an apply handed no digest runs nothing and shows that plan with its digest, and one handed a digest runs the
// plan of that digest or nothing: a plan that changed since is refused before any step and before the rights are
// asked, so the digest an apply answers is the digest it was shown. A plan with admin steps names them all and asks for the rights once, before its
// first step: refused, no step runs. Its admin steps run through the one port of root, and the rights are given back
// when it ends, however it ends.
func (f Machinefiles) Apply(ctx context.Context, machine extension.Machine, in contract.ApplyInput) (applied contract.Applied, err error) {
	follows, err := f.followed(ctx, machine)
	if err != nil {
		return contract.Applied{}, err
	}
	if follows != "" && in.Machinefile != "" && in.Machinefile != follows {
		return contract.Applied{}, contract.FollowsAnother.Of(follows)
	}
	file, err := f.resolve(ctx, machine, in.Machinefile)
	if err != nil {
		return contract.Applied{}, err
	}
	keys, err := f.plan(ctx, machine, file)
	if err != nil {
		return contract.Applied{}, err
	}
	steps := flat(keys)
	said := shown(steps)
	digest := domain.Digest(machine.Name(), file, said)
	switch {
	case in.Seen == nil:
		return contract.Applied{}, contract.Unseen.Of(digest + ", the plan of " + file + " on " + machine.Name() + ": " + domain.Told(said))
	case *in.Seen != digest:
		return contract.Applied{}, contract.PlanChanged.Of(*in.Seen)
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
	applied = contract.Applied{Machine: machine.Name(), File: file, Steps: make([]contract.Done, 0, len(steps)), Digest: digest}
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

// invariant: a diff is the plan read key by key, and it never acts: no step runs and no right is asked. A key whose
// owner plans nothing is present; one it plans a step for is changed, with its steps, and asked with --files, each
// file those steps would write, or why a step cannot say them.
func (f Machinefiles) Diff(ctx context.Context, machine extension.Machine, in contract.DiffInput) (contract.Diff, error) {
	file, err := f.resolve(ctx, machine, in.Machinefile)
	if err != nil {
		return contract.Diff{}, err
	}
	keys, err := f.plan(ctx, machine, file)
	if err != nil {
		return contract.Diff{}, err
	}
	diff := contract.Diff{Machine: machine.Name(), File: file, Rows: make([]contract.Row, len(keys))}
	for i, k := range keys {
		row := contract.Row{Key: k.key, State: contract.Present}
		if len(k.steps) > 0 {
			row.State = contract.Changed
			for _, step := range k.steps {
				row.Steps = append(row.Steps, shown([]planned{{key: k.key, step: step}})...)
				if in.Files == "true" {
					why, _ := step.Unknown()
					row.Writes = append(row.Writes, contract.Writes{Does: step.Does(), Files: step.Files(), Unknown: why})
				}
			}
		}
		diff.Rows[i] = row
	}
	return diff, nil
}

// invariant: a machine follows a file once the file reads as a document of keys this build owns; following it applies
// nothing, runs nothing, and never writes the file: what is kept is its path, in the history of the machine.
func (f Machinefiles) Follow(ctx context.Context, machine extension.Machine, in contract.FollowInput) (contract.Following, error) {
	was, err := f.followed(ctx, machine)
	if err != nil {
		return contract.Following{}, err
	}
	declared, err := f.read(ctx, in.Machinefile)
	if err != nil {
		return contract.Following{}, err
	}
	if _, err := domain.Ordered(slices.Collect(maps.Keys(declared)), f.owned()); err != nil {
		return contract.Following{}, err
	}
	if err := extension.Remember(ctx, machine, contract.Follows, contract.Followed{File: in.Machinefile}); err != nil {
		return contract.Following{}, err
	}
	return contract.Following{Machine: machine.Name(), File: in.Machinefile, Was: was}, nil
}

// invariant: a machine that stops following its file keeps everything it holds: nothing runs on it, nothing is
// removed, and the file is not read.
func (f Machinefiles) Unfollow(ctx context.Context, machine extension.Machine, _ contract.UnfollowInput) (contract.Following, error) {
	was, err := f.followed(ctx, machine)
	if err != nil {
		return contract.Following{}, err
	}
	if was != "" {
		if err := extension.Remember(ctx, machine, contract.Follows, contract.Followed{}); err != nil {
			return contract.Following{}, err
		}
	}
	return contract.Following{Machine: machine.Name(), Was: was}, nil
}

// invariant: the file a machine follows is the last one remembered for it; none remembered, or the last one empty, is
// none.
func (f Machinefiles) followed(ctx context.Context, machine extension.Machine) (string, error) {
	followed, err := extension.HistoryOf[contract.Followed](ctx, machine, contract.Follows)
	if err != nil || len(followed) == 0 {
		return "", err
	}
	return followed[len(followed)-1].File, nil
}

// invariant: a file named is the file read; none named is the file the machine follows, and a machine that follows
// none is refused, never handed a file by a default name.
func (f Machinefiles) resolve(ctx context.Context, machine extension.Machine, named string) (string, error) {
	if named != "" {
		return named, nil
	}
	follows, err := f.followed(ctx, machine)
	if err != nil {
		return "", err
	}
	if follows == "" {
		return "", contract.FollowsNone.Of(machine.Name())
	}
	return follows, nil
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

// invariant: what a machine declares under a key is read from the file it follows, the last one it was made to follow; a
// machine that follows none declares nothing, and a file it follows that is not there or is no document of keys is
// refused, as a plan of it is.
func (f Machinefiles) Declared(ctx context.Context, machine extension.Machine, key string) (string, json.RawMessage, bool, error) {
	file, err := f.followed(ctx, machine)
	if err != nil || file == "" {
		return "", nil, false, err
	}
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

func (f Machinefiles) owned() []string {
	names := make([]string, len(f.Keys))
	for i, key := range f.Keys {
		names[i] = key.Name
	}
	return names
}

func (f Machinefiles) plan(ctx context.Context, machine extension.Machine, file string) ([]keyed, error) {
	declared, err := f.read(ctx, file)
	if err != nil {
		return nil, err
	}
	owners := map[string]extension.Key{}
	for _, key := range f.Keys {
		owners[key.Name] = key
	}
	names, err := domain.Ordered(slices.Collect(maps.Keys(declared)), f.owned())
	if err != nil {
		return nil, err
	}
	keys := make([]keyed, len(names))
	for i, key := range names {
		asked, err := owners[key].Plan(ctx, machine, declared[key])
		if err != nil {
			return nil, contract.KeyRefused.Because(key, err)
		}
		keys[i] = keyed{key: key, steps: asked}
	}
	return keys, nil
}

func flat(keys []keyed) []planned {
	var steps []planned
	for _, k := range keys {
		for _, step := range k.steps {
			steps = append(steps, planned{key: k.key, step: step})
		}
	}
	return steps
}

func shown(steps []planned) []contract.Step {
	said := make([]contract.Step, len(steps))
	for i, p := range steps {
		said[i] = contract.Step{Key: p.key, Does: p.step.Does(), Run: strings.Join(p.step.Run(), " "), Root: p.step.Root()}
	}
	return said
}
