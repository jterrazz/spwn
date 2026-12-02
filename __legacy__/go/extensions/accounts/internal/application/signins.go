package application

import (
	"context"
	"fmt"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts/contract"
	"spwn.sh/extensions/accounts/internal/domain"
)

type SignIns struct{}

type reading struct {
	provider contract.Provider
	state    domain.State
	who      string
}

func (s SignIns) List(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.SignIns, error) {
	readings, err := s.read(ctx, machine)
	if err != nil {
		return contract.SignIns{}, err
	}
	listed := contract.SignIns{Machine: machine.Name(), SignIns: make([]contract.Account, len(readings))}
	for i, r := range readings {
		listed.SignIns[i] = contract.Account{Provider: r.provider.Name, Label: r.provider.Label, State: string(r.state), Who: r.who}
	}
	return listed, nil
}

func (s SignIns) SignIn(ctx context.Context, machine extension.Machine, in contract.ServiceInput) (contract.Started, error) {
	r, err := s.one(ctx, machine, in.Service)
	if err != nil {
		return contract.Started{}, err
	}
	if r.state == domain.SignedIn {
		return contract.Started{}, contract.AlreadySignedIn.Of(r.provider.Name + " as " + r.who)
	}
	printed, err := run(ctx, machine, r.provider.SignIn)
	if err != nil {
		return contract.Started{}, err
	}
	return contract.Started{Machine: machine.Name(), Provider: r.provider.Name, Code: printed}, nil
}

func (s SignIns) SignOut(ctx context.Context, machine extension.Machine, in contract.ServiceInput) (contract.SignedOut, error) {
	r, err := s.one(ctx, machine, in.Service)
	if err != nil {
		return contract.SignedOut{}, err
	}
	if r.state == domain.SignedOut {
		return contract.SignedOut{}, contract.NotSignedIn.Of(r.provider.Name)
	}
	if _, err := run(ctx, machine, r.provider.SignOut); err != nil {
		return contract.SignedOut{}, err
	}
	return contract.SignedOut{Machine: machine.Name(), Provider: r.provider.Name}, nil
}

// value: the key `signins` of a Machinefile: the providers a machine should be signed in to. The plan is one step
// per provider it is not signed in to; the core runs them.
func (s SignIns) Plan(ctx context.Context, machine extension.Machine, wanted []string) ([]extension.Step, error) {
	readings, err := s.read(ctx, machine)
	if err != nil {
		return nil, err
	}
	var steps []extension.Step
	for _, name := range wanted {
		r, offered := find(readings, name)
		switch {
		case !offered:
			return nil, fmt.Errorf("no sign-in is offered under the name %q", name)
		case r.state != domain.SignedIn:
			steps = append(steps, extension.WritesUnknown("sign "+machine.Name()+" in to "+r.provider.Label, r.provider.SignIn, "the tool signed in to keeps its credentials where it chooses"))
		}
	}
	return steps, nil
}

func (s SignIns) Expired(ctx context.Context, machine extension.Machine) ([]extension.Finding, error) {
	readings, err := s.read(ctx, machine)
	if err != nil {
		return nil, err
	}
	var findings []extension.Finding
	for _, r := range readings {
		if r.state == domain.Expired {
			findings = append(findings, extension.Finding{
				Says:   "the sign-in to " + r.provider.Label + " has expired",
				Repair: "run `accounts sign-in " + machine.Name() + " " + r.provider.Name + "`",
			})
		}
	}
	return findings, nil
}

func (s SignIns) read(ctx context.Context, machine extension.Machine) ([]reading, error) {
	providers, err := extension.EntriesOf[contract.Provider](ctx, machine, contract.Kind)
	if err != nil {
		return nil, contract.MachineFailed.Because(machine.Name(), err)
	}
	readings := make([]reading, len(providers))
	for i, provider := range providers {
		ran, err := machine.Run(ctx, provider.Who...)
		if err != nil {
			return nil, contract.MachineFailed.Because(machine.Name(), err)
		}
		state, who := domain.Read(ran.Exit, ran.Output, mark(provider.SignedOut), mark(provider.Expired))
		readings[i] = reading{provider: provider, state: state, who: who}
	}
	return readings, nil
}

func (s SignIns) one(ctx context.Context, machine extension.Machine, name string) (reading, error) {
	readings, err := s.read(ctx, machine)
	if err != nil {
		return reading{}, err
	}
	r, offered := find(readings, name)
	if !offered {
		return reading{}, contract.NoProvider.Of(name)
	}
	return r, nil
}

func mark(declared contract.Mark) domain.Mark {
	return domain.Mark{Exit: declared.Exit, Says: declared.Says}
}

func find(readings []reading, name string) (reading, bool) {
	for _, r := range readings {
		if r.provider.Name == name {
			return r, true
		}
	}
	return reading{}, false
}

func run(ctx context.Context, machine extension.Machine, command []string) (string, error) {
	ran, err := machine.Run(ctx, command...)
	switch {
	case err != nil:
		return "", contract.MachineFailed.Because(machine.Name(), err)
	case ran.Exit != 0:
		return "", contract.MachineFailed.Of(fmt.Sprintf("%s: `%s` answered exit %d", machine.Name(), strings.Join(command, " "), ran.Exit))
	}
	return strings.TrimSpace(ran.Output), nil
}
