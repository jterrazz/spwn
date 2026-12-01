package application

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"
	"sync"
	"time"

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
	key     string
	step    extension.Step
	removes bool
}

// value: one key of the file, in the order of the plan, with the steps its owner answered for it, then, asked to
// remove, the steps that take back what it installed and the file no longer lists.
type keyed struct {
	key     string
	wanted  json.RawMessage
	held    bool
	steps   []extension.Step
	removes []extension.Step
	// value: for a key whose owner carries out its own steps, the act that carries out these steps and no other.
	carry func(ctx context.Context, root extension.AsRoot) ([]extension.Carried, error)
}

func (f Machinefiles) Plan(ctx context.Context, machine extension.Machine, in contract.FileInput) (contract.Plan, error) {
	file, err := f.resolve(ctx, machine, in.Machinefile)
	if err != nil {
		return contract.Plan{}, err
	}
	keys, err := f.plan(ctx, machine, file, in.Phase, false)
	if err != nil {
		return contract.Plan{}, err
	}
	steps := shown(flat(keys))
	return contract.Plan{Machine: machine.Name(), File: file, Steps: steps, Digest: domain.Digest(machine.Name(), file, steps)}, nil
}

// invariant: what is applied is the plan a person was shown, in its order; a step that does not succeed stops the
// steps of its key after it and the steps of every key that waits on it, and every other key's steps still run, so an
// apply run again plans only what is left.
// Asked to remove, the plan also holds the steps each key's owner answers to take back the items its record lists and
// the file no longer does, and the call is confirmed by the machine's name alone. A machine that follows a file is given that file alone, and nothing is read of another. The plan is read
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
	keys, err := f.plan(ctx, machine, file, in.Phase, in.Remove == "true")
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
	return f.carry(ctx, machine, file, digest, keys, true)
}

// invariant: an update moves what the file lists as far as the file allows, and never writes the file: each key whose
// owner moves its items (`Key.Update`) is asked for the steps that move them, for the document the file gives it now,
// and a key that moves nothing is left out. The steps are shown, confirmed by their digest and run exactly as an
// apply's: a step that fails stops its key and what waits on it, and admin steps run through the one port of root,
// asked once. What moved is said, step by step; the record of what was applied is an apply's alone, so an update
// leaves it as it was.
func (f Machinefiles) Update(ctx context.Context, machine extension.Machine, in contract.UpdateInput) (contract.Applied, error) {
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
	keys, err := f.moves(ctx, machine, file)
	if err != nil {
		return contract.Applied{}, err
	}
	said := shown(flat(keys))
	digest := domain.Digest(machine.Name(), file, said)
	switch {
	case in.Seen == nil:
		return contract.Applied{}, contract.Unseen.Of(digest + ", the update of " + file + " on " + machine.Name() + ": " + domain.Told(said))
	case *in.Seen != digest:
		return contract.Applied{}, contract.PlanChanged.Of(*in.Seen)
	}
	return f.carry(ctx, machine, file, digest, keys, false)
}

// invariant: the steps of the keys run in their order, each through the handle or, an admin step, through the one
// authorization asked before the first; a step that does not succeed stops the steps of its key after it and of every
// key that waits on it, and the rest run. Asked to keep, the record of what was applied is written for the keys whose
// steps all ran.
func (f Machinefiles) carry(ctx context.Context, machine extension.Machine, file, digest string, keys []keyed, keeps bool) (applied contract.Applied, err error) {
	steps := flat(keys)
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
	var failed []string
	stopped := map[string]bool{}
	waited := map[string]int{}
	on := map[string]string{}
	for _, k := range keys {
		if k.carry != nil {
			if len(k.steps)+len(k.removes) == 0 {
				continue
			}
			if at := slices.IndexFunc(f.waits(k.key), func(key string) bool { return stopped[key] }); at >= 0 {
				stopped[k.key], on[k.key], waited[k.key] = true, f.waits(k.key)[at], len(k.steps)+len(k.removes)
				continue
			}
			did, err := k.carry(ctx, rights(authorized, k))
			for _, one := range did {
				applied.Steps = append(applied.Steps, contract.Done{Key: k.key, Does: one.Does, Output: strings.TrimSpace(one.Output)})
			}
			if err != nil {
				failed, stopped[k.key] = append(failed, k.key+": "+err.Error()), true
				if left := len(k.steps) + len(k.removes) - len(did) - 1; left > 0 {
					waited[k.key] = left
				}
			}
			continue
		}
		for _, p := range flat([]keyed{k}) {
			if !stopped[p.key] {
				if at := slices.IndexFunc(f.waits(p.key), func(key string) bool { return stopped[key] }); at >= 0 {
					stopped[p.key], on[p.key] = true, f.waits(p.key)[at]
				}
			}
			if stopped[p.key] {
				waited[p.key]++
				continue
			}
			ran, err := f.run(ctx, machine, authorized, p.step)
			switch {
			case err != nil:
				failed, stopped[p.key] = append(failed, p.key+": "+p.step.Does()+": "+err.Error()), true
				continue
			case ran.Exit != 0:
				failed, stopped[p.key] = append(failed, fmt.Sprintf("%s: %s (exit %d)", p.key, p.step.Does(), ran.Exit)), true
				continue
			}
			applied.Steps = append(applied.Steps, contract.Done{Key: p.key, Does: p.step.Does(), Output: strings.TrimSpace(ran.Output)})
		}
	}
	if keeps {
		if err := f.keep(ctx, machine, file, keys, stopped); err != nil {
			return contract.Applied{}, contract.StepFailed.Because("the record of what was applied", err)
		}
	}
	if len(failed) == 0 {
		return applied, nil
	}
	told := strings.Join(failed, "; ")
	for _, p := range steps {
		key := p.key
		switch {
		case waited[key] == 0:
			continue
		case on[key] != "":
			told += fmt.Sprintf("; %s: %d step(s) not run, waiting on %s", key, waited[key], on[key])
		default:
			told += fmt.Sprintf("; %s: %d step(s) after it not run", key, waited[key])
		}
		delete(waited, key)
	}
	if len(applied.Steps) > 0 {
		told += fmt.Sprintf("; %d other step(s) ran", len(applied.Steps))
	}
	return contract.Applied{}, contract.StepFailed.Of(told)
}

// invariant: a diff is the plan read key by key, and it never acts: no step runs and no right is asked. A key whose
// owner plans nothing is present; one it plans a step for is changed, with its steps, and asked with --files, each
// file those steps would write, or why a step cannot say them.
func (f Machinefiles) Diff(ctx context.Context, machine extension.Machine, in contract.DiffInput) (contract.Diff, error) {
	file, err := f.resolve(ctx, machine, in.Machinefile)
	if err != nil {
		return contract.Diff{}, err
	}
	keys, err := f.plan(ctx, machine, file, "", false)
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

// value: whether the released Spwn still holds the machine, as the engine hands what it holds there.
func releasedHolds(machine extension.Machine) bool {
	held := machine.Released()
	return held.Tailnet || len(held.Labels) > 0
}

// invariant: a machine follows a file once the file reads as a document of keys this build owns; following it applies
// nothing, runs nothing, and never writes the file: what is kept is its path, in the history of the machine.
// The hour of the nightly update is kept beside the path: `--nightly` sets it, `--no-nightly` clears it, and neither
// keeps the one the machine had.
func (f Machinefiles) Follow(ctx context.Context, machine extension.Machine, in contract.FollowInput) (contract.Following, error) {
	last, err := f.last(ctx, machine)
	if err != nil {
		return contract.Following{}, err
	}
	nightly := last.Nightly
	switch {
	case in.Nightly != nil && in.NoNightly == "true":
		return contract.Following{}, contract.BadNightly.Of("--nightly " + *in.Nightly + " --no-nightly")
	case in.Nightly != nil:
		if err := hourOf(*in.Nightly); err != nil {
			return contract.Following{}, err
		}
		if releasedHolds(machine) {
			return contract.Following{}, contract.NightlyReleased.Of(machine.Name())
		}
		nightly = *in.Nightly
	case in.NoNightly == "true":
		nightly = ""
	}
	declared, err := f.read(ctx, in.Machinefile)
	if err != nil {
		return contract.Following{}, err
	}
	if _, err := domain.Ordered(slices.Collect(maps.Keys(declared)), f.owned()); err != nil {
		return contract.Following{}, err
	}
	if err := extension.Remember(ctx, machine, contract.Follows, contract.Followed{File: in.Machinefile, Nightly: nightly}); err != nil {
		return contract.Following{}, err
	}
	return contract.Following{Machine: machine.Name(), File: in.Machinefile, Was: last.File, Nightly: nightly}, nil
}

// invariant: the nightly update runs at a beat of the engine, so only while the engine runs: no program of its own
// wakes for it. A machine that follows a file with an hour takes each night once (`due`), and the night is
// written before anything runs, so a night that fails is not run again at the next beat. What it runs is the plan of
// the file the machine follows, as `machinefile plan` answers it then, and nothing is taken back; a plan with an admin
// step runs nothing at night, since nobody is there to give the rights. On a machine the released Spwn still holds no
// night is taken: the released Spwn runs it until the swap.
func (f Machinefiles) Nightly(ctx context.Context, machine extension.Machine, at time.Time) error {
	if releasedHolds(machine) {
		return nil
	}
	follows, err := f.last(ctx, machine)
	if err != nil || follows.File == "" || follows.Nightly == "" {
		return err
	}
	nights, err := extension.HistoryOf[contract.Night](ctx, machine, contract.Nights)
	if err != nil {
		return err
	}
	var last contract.Night
	if len(nights) > 0 {
		last = nights[len(nights)-1]
	}
	night, taken, seen := due(follows.Nightly, last, len(nights) > 0, at)
	if seen {
		if err := extension.Remember(ctx, machine, contract.Nights, contract.Night{Hour: follows.Nightly, At: night.Format(time.RFC3339)}); err != nil {
			return err
		}
	}
	if !taken {
		return nil
	}
	plan, err := f.Plan(ctx, machine, contract.FileInput{})
	if err != nil {
		return err
	}
	if len(plan.Steps) == 0 {
		return nil
	}
	if slices.ContainsFunc(plan.Steps, func(s contract.Step) bool { return s.Root }) {
		return contract.NightRefused.Of(plan.File + " on " + machine.Name())
	}
	_, err = f.Apply(ctx, machine, contract.ApplyInput{Seen: &plan.Digest})
	return err
}

// invariant: a validation asks no owner to plan and runs nothing on any machine: each file is read below the project's
// folder, and every key nothing owns, and every document its owner does not read, is said with what to write
// instead. A file that cannot be read is one refusal, of the whole file.
func (f Machinefiles) Validate(ctx context.Context, _ extension.Machine, in contract.ValidateInput) (contract.Validation, error) {
	validation := contract.Validation{Valid: true, Files: []contract.Validated{}}
	owners := map[string]extension.Key{}
	for _, key := range f.Keys {
		owners[key.Name] = key
	}
	for _, file := range strings.Fields(in.Machinefiles) {
		validated := contract.Validated{File: file, Refused: []contract.Refusal{}}
		declared, err := f.read(ctx, file)
		var refused *failure.Error
		switch {
		case errors.As(err, &refused):
			validated.Refused = append(validated.Refused, contract.Refusal{Says: refused.Error(), Write: refused.Mode.Repair})
		case err != nil:
			validated.Refused = append(validated.Refused, contract.Refusal{Says: err.Error(), Write: contract.BadFile.Repair})
		}
		for _, key := range slices.Sorted(maps.Keys(declared)) {
			owner, owned := owners[key]
			switch {
			case !owned:
				validated.Refused = append(validated.Refused, contract.Refusal{Place: key, Says: contract.UnknownKey.When, Write: contract.UnknownKey.Repair})
			case owner.Accepts != nil:
				if err := owner.Accepts(declared[key]); err != nil {
					validated.Refused = append(validated.Refused, contract.Refusal{Place: key, Says: err.Error(), Write: contract.KeyRefused.Repair})
				}
			}
		}
		validation.Valid = validation.Valid && len(validated.Refused) == 0
		validation.Files = append(validation.Files, validated)
	}
	return validation, nil
}

// invariant: a listing runs nothing and asks for no right: it reads the file the machine follows, and plans it to say
// whether the machine matches it; a plan refused is said, never a refusal of the listing.
func (f Machinefiles) List(ctx context.Context, machine extension.Machine, _ contract.ListInput) (contract.Listing, error) {
	follows, err := f.last(ctx, machine)
	if err != nil {
		return contract.Listing{}, err
	}
	listing := contract.Listing{Machine: machine.Name(), Files: []contract.Listed{}}
	if follows.File == "" {
		return listing, nil
	}
	listed := contract.Listed{File: follows.File, Source: contract.Project, Nightly: follows.Nightly}
	keys, err := f.plan(ctx, machine, follows.File, "", false)
	switch {
	case err != nil:
		listed.Refused = err.Error()
	default:
		listed.Matches = len(flat(keys)) == 0
	}
	listing.Files = append(listing.Files, listed)
	return listing, nil
}

// invariant: an explanation reads the file's chain and nothing else: no owner is asked and nothing runs. Each key is
// said with its document and the file that gives it, in the order of the names; a key named that the chain does not
// declare is `machinefile.no-key`. A key named with a path below it (`plugins.git`) is said at that path alone, with
// everything under it and the file that gives the key; a path its document does not hold is `machinefile.no-key` too.
func (f Machinefiles) Explain(ctx context.Context, machine extension.Machine, in contract.ExplainInput) (contract.Explained, error) {
	file, err := f.resolve(ctx, machine, in.File)
	if err != nil {
		return contract.Explained{}, err
	}
	resolved, err := f.chain(ctx, file)
	if err != nil {
		return contract.Explained{}, err
	}
	explained := contract.Explained{Machine: machine.Name(), File: file, Values: []contract.Value{}}
	named, below, _ := strings.Cut(in.Key, ".")
	for _, key := range slices.Sorted(maps.Keys(resolved)) {
		switch {
		case in.Key == "":
			explained.Values = append(explained.Values, contract.Value{Key: key, Value: resolved[key].Document, From: resolved[key].File})
		case key != named:
		case below == "":
			explained.Values = append(explained.Values, contract.Value{Key: key, Value: resolved[key].Document, From: resolved[key].File})
		default:
			if value, held := domain.Under(resolved[key].Document, below); held {
				explained.Values = append(explained.Values, contract.Value{Key: in.Key, Value: value, From: resolved[key].File})
			}
		}
	}
	if in.Key != "" && len(explained.Values) == 0 {
		return contract.Explained{}, contract.NoKey.Of(in.Key)
	}
	return explained, nil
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
	last, err := f.last(ctx, machine)
	return last.File, err
}

func (f Machinefiles) last(ctx context.Context, machine extension.Machine) (contract.Followed, error) {
	followed, err := extension.HistoryOf[contract.Followed](ctx, machine, contract.Follows)
	if err != nil || len(followed) == 0 {
		return contract.Followed{}, err
	}
	return followed[len(followed)-1], nil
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

// invariant: a key that carries out its own steps runs an admin step only through the authorization the plan holds,
// and only one of its own key's admin steps that plan named, with its exact command, once each: the authorization
// covers the steps shown, as many times as they were shown. Any other is refused, a step already run is refused, and
// so is every one when the plan named none.
func rights(authorized system.Authorized, k keyed) extension.AsRoot {
	var named, spent [][]string
	for _, step := range slices.Concat(k.steps, k.removes) {
		if step.Root() {
			named = append(named, step.Run())
		}
	}
	var guard sync.Mutex
	use := func(admin extension.Step) error {
		guard.Lock()
		defer guard.Unlock()
		run := admin.Run()
		same := func(named []string) bool { return slices.Equal(named, run) }
		at := slices.IndexFunc(named, same)
		switch {
		case authorized == nil || !admin.Root() || at < 0 && !slices.ContainsFunc(spent, same):
			return contract.RootRefused.Of(k.key + ": " + admin.Does() + ": no admin step of the plan that was read")
		case at < 0:
			return contract.RootRefused.Of(k.key + ": " + admin.Does() + ": it ran once already, as the plan named it")
		}
		spent, named = append(spent, named[at]), slices.Delete(named, at, at+1)
		return nil
	}
	return func(ctx context.Context, admin extension.Step) (extension.Ran, error) {
		if err := use(admin); err != nil {
			return extension.Ran{}, err
		}
		ran, err := authorized.Run(ctx, command(admin))
		return extension.Ran{Output: ran.Output, Exit: ran.Exit}, err
	}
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

// invariant: the image phase of a file is carried out on a machine exactly as an apply of it is, its plan read and
// run at once, since a build asks nothing: the same plan, its admin steps named to the same port of root and
// authorized once, a step that fails stopping its key and refusing the whole.
func (f Machinefiles) Bake(ctx context.Context, machine extension.Machine, file string) error {
	phase := string(extension.PhaseImage)
	plan, err := f.Plan(ctx, machine, contract.FileInput{Machinefile: file, Phase: phase})
	if err != nil {
		return err
	}
	_, err = f.Apply(ctx, machine, contract.ApplyInput{Machinefile: file, Phase: phase, Seen: &plan.Digest})
	return err
}

// value: each key a file declares, its chain resolved, read with no machine in mind.
func (f Machinefiles) Resolved(ctx context.Context, file string) (map[string]json.RawMessage, error) {
	return f.read(ctx, file)
}

// invariant: what a file declares is what its chain resolves to: each key from the file itself, or else from the files
// it extends, as `domain.Resolve` rules. `extends` is the brick's own word, never a key handed to an owner.
func (f Machinefiles) read(ctx context.Context, file string) (map[string]json.RawMessage, error) {
	resolved, err := f.chain(ctx, file)
	if err != nil {
		return nil, err
	}
	declared := make(map[string]json.RawMessage, len(resolved))
	for key, given := range resolved {
		declared[key] = given.Document
	}
	return declared, nil
}

// invariant: a chain is read once per file, however many files of it extend that one, and each file below the
// project's folder alone.
func (f Machinefiles) chain(ctx context.Context, file string) (map[string]domain.Given, error) {
	read := map[string]map[string]json.RawMessage{}
	return domain.Resolve(file, func(name string) (map[string]json.RawMessage, error) {
		if kept, done := read[name]; done {
			return kept, nil
		}
		own, err := f.one(ctx, name)
		read[name] = own
		return own, err
	})
}

// invariant: a file is read below the project's folder alone: one the folder does not give is refused with the
// door's reason, never read some other way.
func (f Machinefiles) one(ctx context.Context, file string) (map[string]json.RawMessage, error) {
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

func (f Machinefiles) waits(name string) []string {
	for _, key := range f.Keys {
		if key.Name == name {
			return key.Waits
		}
	}
	return nil
}

func (f Machinefiles) owned() []string {
	names := make([]string, len(f.Keys))
	for i, key := range f.Keys {
		names[i] = key.Name
	}
	return names
}

// invariant: a plan reads the keys of one part of a machine's life, apply when none is named: a key planned in
// another is left out of it. Asked to remove, every key of that part whose owner takes back what it installed is
// read, the ones the file no longer holds included.
func (f Machinefiles) plan(ctx context.Context, machine extension.Machine, file, phase string, remove bool) ([]keyed, error) {
	part, err := domain.PhaseOf(phase)
	if err != nil {
		return nil, err
	}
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
	if remove {
		for _, key := range f.Keys {
			if (key.Remove != nil || key.Prepare != nil) && !slices.Contains(names, key.Name) {
				names = append(names, key.Name)
			}
		}
	}
	waits := map[string][]string{}
	for _, key := range f.Keys {
		waits[key.Name] = key.Waits
	}
	if names, err = domain.Waiting(names, waits); err != nil {
		return nil, err
	}
	var record contract.Record
	if remove {
		if record, err = f.record(ctx, machine, file); err != nil {
			return nil, err
		}
	}
	keys := make([]keyed, 0, len(names))
	for _, key := range names {
		owner := owners[key]
		if !domain.In(string(owner.Phase), part) {
			continue
		}
		wanted, held := declared[key]
		k := keyed{key: key, wanted: wanted, held: held}
		if owner.Prepare != nil {
			if k, err = prepared(ctx, machine, owner, k, record.Keys[key], remove); err != nil {
				return nil, err
			}
			if held || len(k.removes) > 0 {
				keys = append(keys, k)
			}
			continue
		}
		if held {
			k.steps, err = owner.Plan(ctx, machine, wanted)
			if err != nil {
				return nil, contract.KeyRefused.Because(key, err)
			}
		}
		if remove && owner.Remove != nil {
			k.removes, err = removes(ctx, machine, owner, record.Keys[key], wanted)
			if err != nil {
				return nil, contract.KeyRefused.Because(key, err)
			}
		}
		if held || len(k.removes) > 0 {
			keys = append(keys, k)
		}
	}
	return keys, nil
}

// invariant: an update reads the file as a plan does, whole and in the same order, and asks only the owners of the
// apply part that move their items, for the document the file gives them; a key whose owner moves nothing, or moves
// nothing now, is left out.
func (f Machinefiles) moves(ctx context.Context, machine extension.Machine, file string) ([]keyed, error) {
	declared, err := f.read(ctx, file)
	if err != nil {
		return nil, err
	}
	names, err := domain.Ordered(slices.Collect(maps.Keys(declared)), f.owned())
	if err != nil {
		return nil, err
	}
	owners := map[string]extension.Key{}
	waits := map[string][]string{}
	for _, key := range f.Keys {
		owners[key.Name], waits[key.Name] = key, key.Waits
	}
	if names, err = domain.Waiting(names, waits); err != nil {
		return nil, err
	}
	var keys []keyed
	for _, key := range names {
		owner := owners[key]
		if owner.Update == nil || !domain.In(string(owner.Phase), string(extension.PhaseApply)) {
			continue
		}
		steps, err := owner.Update(ctx, machine, declared[key])
		if err != nil {
			return nil, contract.KeyRefused.Because(key, err)
		}
		if len(steps) > 0 {
			keys = append(keys, keyed{key: key, wanted: declared[key], held: true, steps: steps})
		}
	}
	return keys, nil
}

// invariant: a key is handed for removal only the items of the document its record keeps that the wanted one no longer
// lists, and is never asked with none; of what it answers, only the removals of those items are kept, so nothing the
// record does not list is ever taken back, whatever the key answers.
func removes(ctx context.Context, machine extension.Machine, owner extension.Key, applied, wanted json.RawMessage) ([]extension.Step, error) {
	gone, err := goneOf(owner, applied, wanted)
	if err != nil {
		return nil, err
	}
	if len(gone) == 0 {
		return nil, nil
	}
	removals, err := owner.Remove(ctx, machine, gone)
	if err != nil {
		return nil, err
	}
	var steps []extension.Step
	for _, removal := range removals {
		if slices.Contains(gone, removal.Item) {
			steps = append(steps, removal.Steps...)
		}
	}
	return steps, nil
}

// value: the items of the document the record keeps for a key that the wanted one no longer lists.
func goneOf(owner extension.Key, applied, wanted json.RawMessage) ([]string, error) {
	recorded, err := listed(owner, applied)
	if err != nil {
		return nil, err
	}
	kept, err := listed(owner, wanted)
	if err != nil {
		return nil, err
	}
	return domain.Gone(recorded, kept), nil
}

// invariant: a key that carries out its own steps is handed, asked to remove, only the items its record lists and the
// wanted document no longer does, as any key is; a removal it answers of any other item refuses its whole plan, since
// the core cannot take one removal out of an act the key carries out itself. The steps kept are the core's own copy,
// taken here, so what the key still holds of them never changes what was shown, digested and authorized.
func prepared(ctx context.Context, machine extension.Machine, owner extension.Key, k keyed, applied json.RawMessage, remove bool) (keyed, error) {
	var gone []string
	if remove {
		var err error
		if gone, err = goneOf(owner, applied, k.wanted); err != nil {
			return k, contract.KeyRefused.Because(k.key, err)
		}
	}
	var wanted json.RawMessage
	if k.held {
		wanted = k.wanted
	}
	plan, err := owner.Prepare(ctx, machine, wanted, gone)
	if err != nil {
		return k, contract.KeyRefused.Because(k.key, err)
	}
	k.steps, k.carry = slices.Clone(plan.Steps), plan.Carry
	for _, removal := range plan.Removes {
		if !slices.Contains(gone, removal.Item) {
			return k, contract.KeyRefused.Of(k.key + ": it would take back " + removal.Item + ", which the record of the file does not list")
		}
		k.removes = append(k.removes, removal.Steps...)
	}
	if len(k.steps)+len(k.removes) > 0 && k.carry == nil {
		return k, contract.KeyRefused.Of(k.key + ": it answered steps and nothing that carries them out")
	}
	return k, nil
}

func listed(owner extension.Key, document json.RawMessage) ([]string, error) {
	if len(document) == 0 || string(document) == "null" || owner.Items == nil {
		return nil, nil
	}
	return owner.Items(document)
}

// invariant: the record read for a file is the last one written for that file; another file's, or none, is empty.
func (f Machinefiles) record(ctx context.Context, machine extension.Machine, file string) (contract.Record, error) {
	kept, err := extension.HistoryOf[contract.Record](ctx, machine, contract.Applies)
	if err != nil {
		return contract.Record{}, err
	}
	if len(kept) == 0 || kept[len(kept)-1].File != file {
		return contract.Record{File: file, Keys: map[string]json.RawMessage{}}, nil
	}
	last := kept[len(kept)-1]
	if last.Keys == nil {
		last.Keys = map[string]json.RawMessage{}
	}
	return last, nil
}

// invariant: a key whose planned steps all ran is recorded with the document it applied, or dropped from the record
// when the file no longer holds it; a key with no step, or one whose step failed, keeps what the record said.
func (f Machinefiles) keep(ctx context.Context, machine extension.Machine, file string, keys []keyed, stopped map[string]bool) error {
	record, err := f.record(ctx, machine, file)
	if err != nil {
		return err
	}
	changed := false
	for _, k := range keys {
		if len(k.steps)+len(k.removes) == 0 || stopped[k.key] {
			continue
		}
		changed = true
		if k.held {
			record.Keys[k.key] = k.wanted
			continue
		}
		delete(record.Keys, k.key)
	}
	if !changed {
		return nil
	}
	return extension.Remember(ctx, machine, contract.Applies, record)
}

func flat(keys []keyed) []planned {
	var steps []planned
	for _, k := range keys {
		for _, step := range k.steps {
			steps = append(steps, planned{key: k.key, step: step})
		}
		for _, step := range k.removes {
			steps = append(steps, planned{key: k.key, step: step, removes: true})
		}
	}
	return steps
}

func shown(steps []planned) []contract.Step {
	said := make([]contract.Step, len(steps))
	for i, p := range steps {
		said[i] = contract.Step{Key: p.key, Does: p.step.Does(), Run: strings.Join(p.step.Run(), " "), Root: p.step.Root(), Removes: p.removes}
	}
	return said
}
