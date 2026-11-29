package application

import (
	"context"
	"fmt"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/effect"
	"spwn.sh/core/machine/setting/contract"
	needs "spwn.sh/core/machine/setting/internal/application/contract"
	"spwn.sh/core/machine/setting/internal/domain"
)

type Settings struct {
	Shelf  needs.Shelf
	Values needs.Values
	// invariant: the effects of the plugins of the store are found by their name, and no name is written in this
	// brick.
	Given []effect.Effect
}

func (s Settings) Set(ctx context.Context, machine extension.Machine, in contract.SetInput) (contract.Applied, error) {
	given, declared, err := s.find(in.Name)
	if err != nil {
		return contract.Applied{}, err
	}
	var steps []extension.Step
	if given == nil {
		if err := domain.Accept(declared, in.Value); err != nil {
			return contract.Applied{}, err
		}
	} else if steps, err = given.Set(in.Value); err != nil {
		return contract.Applied{}, contract.BadValue.Because(in.Name+"="+in.Value, err)
	}
	did, err := run(ctx, machine, in.Name, steps)
	if err != nil {
		return contract.Applied{}, err
	}
	if err := s.Values.Set(machine.Name(), in.Name, in.Value); err != nil {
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
	if _, err := s.value(machine, in.Name); err != nil {
		return contract.Cleared{}, err
	}
	var steps []extension.Step
	if given != nil {
		steps = given.Undo
	}
	did, err := run(ctx, machine, in.Name, steps)
	if err != nil {
		return contract.Cleared{}, err
	}
	if err := s.Values.Unset(machine.Name(), in.Name); err != nil {
		return contract.Cleared{}, contract.StoreFailed.Because(in.Name, err)
	}
	return contract.Cleared{Machine: machine.Name(), Name: in.Name, Effect: domain.Effect(did, "forgotten")}, nil
}

// value: what makes a name a setting: a setting given by code under that name, or else an entry of the store,
// whose value is accepted by the rule and kept.
func (s Settings) find(raw string) (*effect.Effect, domain.Declared, error) {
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
		ran, err := machine.Run(ctx, step.Run...)
		switch {
		case err != nil:
			return nil, contract.NotApplied.Because(name, err)
		case ran.Exit != 0:
			return nil, contract.NotApplied.Of(fmt.Sprintf("%s: %s (exit %d)", name, step.Does, ran.Exit))
		}
		did = append(did, step.Does)
	}
	return did, nil
}
