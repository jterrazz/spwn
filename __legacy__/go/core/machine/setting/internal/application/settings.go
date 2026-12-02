package application

import (
	"context"
	"fmt"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/setting/contract"
	"spwn.sh/core/machine/setting/internal/application/gateway"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/plugin"
)

type Settings struct {
	Shelf  gateway.Shelf
	Values gateway.Values
	// invariant: the effects of the plugins of the store are found by their name, and no name is written in this
	// brick.
	Given []plugin.Effect
	Homes gateway.Homes
}

func (s Settings) Set(ctx context.Context, machine extension.Machine, in contract.SetInput) (contract.Applied, error) {
	given, declared, err := s.find(in.Name)
	if err != nil {
		return contract.Applied{}, err
	}
	if err := here(machine, given); err != nil {
		return contract.Applied{}, err
	}
	var (
		steps []extension.Step
		did   []string
		back  = func() {}
	)
	switch {
	case given == nil:
		if err := domain.Accept(declared, in.Value); err != nil {
			return contract.Applied{}, err
		}
	case given.Blocks != nil:
		last, held, err := s.Values.Get(machine.Name(), in.Name)
		if err != nil {
			return contract.Applied{}, contract.StoreFailed.Because(in.Name, err)
		}
		home, err := s.home(ctx, machine, in.Name)
		if err != nil {
			return contract.Applied{}, err
		}
		if did, back, err = s.keep(ctx, home, *given, in.Value, held, last); err != nil {
			return contract.Applied{}, err
		}
	default:
		if steps, err = given.Set(in.Value); err != nil {
			return contract.Applied{}, contract.BadValue.Because(in.Name+"="+in.Value, err)
		}
	}
	ran, err := run(ctx, machine, in.Name, steps)
	if err != nil {
		return contract.Applied{}, err
	}
	did = append(did, ran...)
	// invariant: a block is never left unrecorded: when its value cannot be kept, every file the value wrote is put
	// back as it was read, so the next set finds no block of the owner's where Spwn wrote one.
	if err := s.Values.Set(machine.Name(), in.Name, in.Value); err != nil {
		back()
		return contract.Applied{}, contract.StoreFailed.Because(in.Name, err)
	}
	return contract.Applied{Machine: machine.Name(), Name: in.Name, Value: in.Value, Effect: domain.Effect(did, "kept")}, nil
}

func (s Settings) Get(_ context.Context, machine extension.Machine, in contract.NameInput) (contract.Setting, error) {
	if _, _, err := s.find(in.Name); err != nil {
		return contract.Setting{}, err
	}
	value, err := s.value(machine, in.Name)
	if err != nil {
		return contract.Setting{}, err
	}
	return contract.Setting{Machine: machine.Name(), Name: in.Name, Value: value}, nil
}

func (s Settings) Unset(ctx context.Context, machine extension.Machine, in contract.NameInput) (contract.Cleared, error) {
	given, _, err := s.find(in.Name)
	if err != nil {
		return contract.Cleared{}, err
	}
	if err := here(machine, given); err != nil {
		return contract.Cleared{}, err
	}
	value, err := s.value(machine, in.Name)
	if err != nil {
		return contract.Cleared{}, err
	}
	var (
		steps []extension.Step
		did   []string
	)
	switch {
	case given == nil:
	case given.Blocks != nil:
		home, err := s.home(ctx, machine, in.Name)
		if err != nil {
			return contract.Cleared{}, err
		}
		if did, err = s.takeBack(ctx, home, *given, value); err != nil {
			return contract.Cleared{}, err
		}
	default:
		steps = given.Undo
	}
	ran, err := run(ctx, machine, in.Name, steps)
	if err != nil {
		return contract.Cleared{}, err
	}
	did = append(did, ran...)
	if err := s.Values.Unset(machine.Name(), in.Name); err != nil {
		return contract.Cleared{}, contract.StoreFailed.Because(in.Name, err)
	}
	return contract.Cleared{Machine: machine.Name(), Name: in.Name, Effect: domain.Effect(did, "forgotten")}, nil
}

// value: what makes a name a setting: a setting given by code under that name, or else an entry of the store,
// whose value is accepted by the rule and kept.
func (s Settings) find(raw string) (*plugin.Effect, domain.Declared, error) {
	name, err := domain.Named(raw)
	if err != nil {
		return nil, domain.Declared{}, err
	}
	for i := range s.Given {
		if s.Given[i].Name == name {
			return &s.Given[i], domain.Declared{}, nil
		}
	}
	declared, found, err := s.Shelf.Setting(name)
	switch {
	case err != nil:
		return nil, declared, contract.StoreFailed.Because(name, err)
	case !found:
		return nil, declared, contract.UnknownSetting.Of(name)
	}
	return nil, declared, nil
}

// invariant: a setting that changes files, by steps or by blocks, changes none of this Mac's: they stay the released
// Spwn's, its configuration of git and its keys among them, until Spwn Next replaces it here. A setting that is a
// value alone is kept for this Mac as for any machine.
func here(machine extension.Machine, given *plugin.Effect) error {
	if given != nil && machine.Name() == extension.ThisMac {
		return contract.NotHere.Of(given.Name)
	}
	return nil
}

func (s Settings) home(ctx context.Context, machine extension.Machine, name string) (system.Files, error) {
	if s.Homes == nil {
		return nil, contract.NoHome.Of(name + " on " + machine.Name())
	}
	home, err := s.Homes(ctx, machine)
	if err != nil {
		return nil, contract.NoHome.Because(name+" on "+machine.Name(), err)
	}
	return home, nil
}

func (s Settings) value(machine extension.Machine, name string) (string, error) {
	value, set, err := s.Values.Get(machine.Name(), name)
	switch {
	case err != nil:
		return "", contract.StoreFailed.Because(name, err)
	case !set:
		return "", contract.NotSet.Of(name)
	}
	return value, nil
}

// invariant: the steps run in order, on the machine, through the handle; the first that does not succeed stops the
// rest, and nothing is kept.
func run(ctx context.Context, machine extension.Machine, name string, steps []extension.Step) ([]string, error) {
	var did []string
	for _, step := range steps {
		ran, err := machine.Run(ctx, step.Run()...)
		switch {
		case err != nil:
			return nil, contract.NotApplied.Because(name, err)
		case ran.Exit != 0:
			return nil, contract.NotApplied.Of(fmt.Sprintf("%s: %s (exit %d)", name, step.Does(), ran.Exit))
		}
		did = append(did, step.Does())
	}
	return did, nil
}
