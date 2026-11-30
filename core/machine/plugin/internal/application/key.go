package application

import (
	"context"
	"slices"

	"spwn.sh/core/extension"
	"spwn.sh/core/machine/plugin/contract"
)

// invariant: the key `plugins` of a Machinefile installs through the path of `plugins install` alone, and names no
// plugin again: a recorded plugin whose app or fetched body changed since its install refuses the whole plan, and is
// confirmed again by name with `plugins install --confirm`, never by the file. Each record is written before its
// manager runs and read again after; a step whose writes cannot be said runs only on the owner's word, and on a Mac a
// script runs confined. Its admin steps run through the one authorization the Machinefile holds for the whole plan.
// Asked to take back, it takes back only a plugin a record of the machine holds, only what that record says its install
// added, and never one a plugin the file still wants requires.
func (p Plugins) Prepare(ctx context.Context, machine extension.Machine, wanted *[]string, gone []string) (extension.Prepared, error) {
	records, err := p.records(ctx, machine)
	if err != nil {
		return extension.Prepared{}, err
	}
	var installs []act
	var begun []contract.Install
	var needed []string
	if wanted != nil && len(*wanted) > 0 {
		if installs, begun, needed, err = p.installs(ctx, machine, records, *wanted, nil); err != nil {
			return extension.Prepared{}, err
		}
	}
	gone = slices.DeleteFunc(slices.Clone(gone), func(name string) bool { return slices.Contains(needed, name) })
	removes, removing, err := p.removals(ctx, machine, records, gone)
	if err != nil {
		return extension.Prepared{}, err
	}
	var prepared extension.Prepared
	for _, a := range installs {
		prepared.Steps = append(prepared.Steps, a.step)
	}
	for _, name := range gone {
		removal := extension.Removal{Item: name}
		for _, a := range removes {
			if a.plugin == name {
				removal.Steps = append(removal.Steps, a.step)
			}
		}
		if len(removal.Steps) > 0 {
			prepared.Removes = append(prepared.Removes, removal)
		}
	}
	prepared.Carry = func(ctx context.Context, root extension.AsRoot) ([]extension.Carried, error) {
		acts := slices.Concat(installs, removes)
		if err := asked(ctx, installs); err != nil {
			return nil, err
		}
		if err := p.asUser(acts); err != nil {
			return nil, err
		}
		mac, err := p.mac(ctx, machine, acts)
		if err != nil {
			return nil, err
		}
		for _, record := range begun {
			if err := p.Records.Put(ctx, record); err != nil {
				return nil, contract.RecordUnwritten.Because(record.Plugin, err)
			}
		}
		installed, ran := p.carry(ctx, machine, installs, mac, root)
		if err := p.settle(ctx, machine, begun, false, finished(installs, installed)); err != nil && ran == nil {
			ran = err
		}
		carried := done(installed)
		if ran != nil {
			return carried, ran
		}
		took, ran := p.carry(ctx, machine, removes, mac, root)
		if err := p.settle(ctx, machine, removing, true, finished(removes, took)); err != nil && ran == nil {
			ran = err
		}
		return append(carried, done(took)...), ran
	}
	return prepared, nil
}

// value: the plugins a document of the key lists, by their Library names.
func Listed(wanted []string) []string {
	return wanted
}

func done(changed contract.Changed) []extension.Carried {
	carried := make([]extension.Carried, len(changed.Steps))
	for i, step := range changed.Steps {
		carried[i] = extension.Carried{Does: step.Does}
	}
	return carried
}
