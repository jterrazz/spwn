package application

import (
	"context"
	"maps"
	"slices"

	"spwn.sh/core/extension"
	"spwn.sh/core/machine/setting/contract"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/plugin"
)

// value: one setting a plan of the key changes: the value it is set to, or none when it is taken back.
type pending struct {
	name  string
	value string
	set   bool
	does  string
}

// invariant: the key `settings` of a Machinefile changes a setting through the path of `settings set` and `settings
// unset` alone: a value refused there refuses the whole plan before anything runs, a setting that changes files of
// This Mac is refused there as `settings set` refuses it, and a block lands between its markers as `settings set` lands
// it. A setting whose kept value is the one the file says plans nothing. Each setting is one step of the plan, the
// files it writes named. Asked to take back, only a setting whose value this Mac keeps for the machine is taken back,
// as `settings unset` takes it back: a block is taken only while it is still exactly Spwn's.
func (s Settings) Prepare(ctx context.Context, machine extension.Machine, wanted *map[string]string, gone []string) (extension.Prepared, error) {
	var prepared extension.Prepared
	var changes []pending
	if wanted != nil {
		for _, name := range slices.Sorted(maps.Keys(*wanted)) {
			value := (*wanted)[name]
			given, declared, err := s.find(name)
			if err != nil {
				return extension.Prepared{}, err
			}
			if err := here(machine, given); err != nil {
				return extension.Prepared{}, err
			}
			last, held, err := s.Values.Get(machine.Name(), name)
			if err != nil {
				return extension.Prepared{}, contract.StoreFailed.Because(name, err)
			}
			if held && last == value {
				continue
			}
			files, unknown, err := writes(given, value, func() error { return domain.Accept(declared, value) })
			if err != nil {
				return extension.Prepared{}, err
			}
			c := pending{name: name, value: value, set: true, does: "set " + name + " to " + value}
			prepared.Steps = append(prepared.Steps, shown(c.does, []string{"settings", "set", name, value}, files, unknown))
			changes = append(changes, c)
		}
	}
	for _, name := range gone {
		given, _, err := s.find(name)
		if err != nil {
			return extension.Prepared{}, err
		}
		last, held, err := s.Values.Get(machine.Name(), name)
		switch {
		case err != nil:
			return extension.Prepared{}, contract.StoreFailed.Because(name, err)
		case !held:
			continue
		}
		if err := here(machine, given); err != nil {
			return extension.Prepared{}, err
		}
		files, unknown, err := undoes(given, last)
		if err != nil {
			return extension.Prepared{}, err
		}
		c := pending{name: name, does: "take back " + name}
		prepared.Removes = append(prepared.Removes, extension.Removal{Item: name, Steps: []extension.Step{shown(c.does, []string{"settings", "unset", name}, files, unknown)}})
		changes = append(changes, c)
	}
	prepared.Carry = func(ctx context.Context, _ extension.AsRoot) ([]extension.Carried, error) {
		var carried []extension.Carried
		for _, c := range changes {
			effect := ""
			if c.set {
				applied, err := s.Set(ctx, machine, contract.SetInput{Name: c.name, Value: c.value})
				if err != nil {
					return carried, err
				}
				effect = applied.Effect
			} else {
				cleared, err := s.Unset(ctx, machine, contract.NameInput{Name: c.name})
				if err != nil {
					return carried, err
				}
				effect = cleared.Effect
			}
			carried = append(carried, extension.Carried{Does: c.does, Output: effect})
		}
		return carried, nil
	}
	return prepared, nil
}

// value: the names a document of the key lists: the settings it sets.
func Named(wanted map[string]string) []string {
	return slices.Sorted(maps.Keys(wanted))
}

// value: the files a value of a setting writes: the files of its blocks, or of its steps; none for a value kept alone.
// A value refused is refused here, as `settings set` refuses it.
func writes(given *plugin.Effect, value string, accept func() error) ([]string, string, error) {
	switch {
	case given == nil:
		if err := accept(); err != nil {
			return nil, "", err
		}
		return nil, "", nil
	case given.Blocks != nil:
		blocks, err := given.Blocks(value)
		if err != nil {
			return nil, "", contract.BadValue.Because(given.Name+"="+value, err)
		}
		return blocked(blocks), "", nil
	}
	steps, err := given.Set(value)
	if err != nil {
		return nil, "", contract.BadValue.Because(given.Name+"="+value, err)
	}
	files, unknown := stepped(steps)
	return files, unknown, nil
}

// value: the files taking a setting back writes: the files of the blocks its kept value wrote, or of its undo.
func undoes(given *plugin.Effect, last string) ([]string, string, error) {
	switch {
	case given == nil:
		return nil, "", nil
	case given.Blocks != nil:
		blocks, err := given.Blocks(last)
		if err != nil {
			return nil, "", contract.NotApplied.Because(given.Name, err)
		}
		return blocked(blocks), "", nil
	}
	files, unknown := stepped(given.Undo)
	return files, unknown, nil
}

func blocked(blocks []plugin.Block) []string {
	var files []string
	for _, block := range blocks {
		if !slices.Contains(files, block.File) {
			files = append(files, block.File)
		}
	}
	return files
}

func stepped(steps []extension.Step) ([]string, string) {
	var files []string
	for _, step := range steps {
		if why, unknown := step.Unknown(); unknown {
			return nil, why
		}
		for _, file := range step.Files() {
			if !slices.Contains(files, file) {
				files = append(files, file)
			}
		}
	}
	return files, ""
}

func shown(does string, run, files []string, unknown string) extension.Step {
	if unknown != "" {
		return extension.WritesUnknown(does, run, unknown)
	}
	return extension.Writes(does, run, files...)
}
