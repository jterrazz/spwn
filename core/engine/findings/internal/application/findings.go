package application

import (
	"context"

	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/findings/internal/application/gateway"
	"spwn.sh/core/engine/findings/internal/domain"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
)

// value: what one check found on a machine: what it says, and the repair.
type Found struct {
	Says   string
	Repair string
}

// value: a check a part of the program gave, read on a machine by its name.
type Check struct {
	Name string
	Read func(ctx context.Context, machine string) ([]Found, error)
}

// value: another Mac, as the link gives it: its name, and the needs it reports, as it wrote them.
type Reporter struct {
	Mac  string
	Read func(ctx context.Context) ([]contract.Need, error)
}

type Findings struct {
	// invariant: every check the program was given is read on every machine that is there, in the order it was given;
	// none is known here by name.
	Checks []Check
	// value: the names of the machines that are there; nil when no space gave any.
	Machines func(ctx context.Context) ([]string, error)
	// value: the other Macs that report what they need, in the order the link lists them; none until there is a link.
	Reporters []Reporter
	// value: this Mac, whose permissions raise a need; none for a program that reads none.
	Mac gateway.Mac
}

func (f Findings) machines(ctx context.Context) ([]string, error) {
	if f.Machines == nil {
		return nil, nil
	}
	return f.Machines(ctx)
}

func (f Findings) of(ctx context.Context, machine string) []contract.Need {
	var needs []contract.Need
	for _, check := range f.Checks {
		found, err := check.Read(ctx, machine)
		if err != nil {
			needs = append(needs, domain.Unread(machine, check.Name, err))
			continue
		}
		for _, one := range found {
			needs = append(needs, domain.Found(machine, check.Name, one.Says, one.Repair))
		}
	}
	if machine == extension.ThisMac {
		needs = append(needs, f.given(ctx)...)
	}
	return needs
}

// invariant: a permission raises a need only from what it was read to be: one the work needs that this Mac refused is
// `bad`, one it needs that macOS never asked is `warn`, each fixed by asking it here; one that is given, one the work
// can do without, and one that could not be read raise none, since nothing was read that this Mac must do. A list
// that cannot be read at all is a need, never a silence.
func (f Findings) given(ctx context.Context) []contract.Need {
	if f.Mac == nil {
		return nil
	}
	permissions, err := f.Mac.Permissions(ctx)
	if err != nil {
		return []contract.Need{domain.Unread(extension.ThisMac, "permissions", err)}
	}
	var needs []contract.Need
	for _, permission := range permissions {
		if !permission.Required {
			continue
		}
		fix := &contract.Fix{Call: "permissions.ask", Arguments: map[string]string{"permission": permission.Name}}
		repair := "give it in System Settings, " + permission.Place + ", or press Ask"
		switch permission.State {
		case "missing":
			need := domain.Found(extension.ThisMac, "permissions", permission.Name+" is refused to Spwn, which needs it: "+permission.Reason, repair)
			need.Tone, need.Fix = domain.Bad, fix
			needs = append(needs, need)
		case "not-asked":
			need := domain.Found(extension.ThisMac, "permissions", permission.Name+" was never asked of this Mac, and Spwn needs it: "+permission.Reason, repair)
			need.Fix = fix
			needs = append(needs, need)
		}
	}
	return needs
}

func (f Findings) reported(ctx context.Context) []contract.Need {
	var needs []contract.Need
	for _, reporter := range f.Reporters {
		said, err := reporter.Read(ctx)
		if err != nil {
			needs = append(needs, domain.Unasked(reporter.Mac, err))
			continue
		}
		for _, one := range said {
			needs = append(needs, domain.Reported(reporter.Mac, one))
		}
	}
	return needs
}

func (f Findings) List(ctx context.Context, _ contract.NoInput) (contract.Needs, error) {
	machines, err := f.machines(ctx)
	if err != nil {
		return contract.Needs{}, contract.Unread.Because("the machines", err)
	}
	needs := []contract.Need{}
	for _, machine := range machines {
		needs = append(needs, f.of(ctx, machine)...)
	}
	needs = append(needs, f.reported(ctx)...)
	return contract.Needs{Needs: domain.Ranked(needs), Counts: domain.Counted(machines, needs)}, nil
}

func (f Findings) Show(ctx context.Context, in contract.NeedInput) (contract.Need, error) {
	listed, err := f.List(ctx, contract.NoInput{})
	if err != nil {
		return contract.Need{}, err
	}
	for _, need := range listed.Needs {
		if need.ID == in.ID {
			return need, nil
		}
	}
	return contract.Need{}, contract.NoNeed.Of(in.ID)
}

// invariant: a need is fixed only through the closed list, by the call this Mac's own read gave it; one another Mac
// reported, and one fixed by hand, are refused before anything runs.
func (f Findings) runnable(ctx context.Context, in contract.NeedInput) (contract.Need, error) {
	need, err := f.Show(ctx, in)
	if err != nil {
		return contract.Need{}, err
	}
	return need, domain.Runnable(need)
}

func (f Findings) Plan(ctx context.Context, in contract.NeedInput) (call.Plan, error) {
	need, err := f.runnable(call.Reading(ctx), in)
	if err != nil {
		return call.Plan{}, err
	}
	return call.Plan{Steps: []string{"ask this Mac for " + need.Fix.Arguments["permission"] + ": open the place of System Settings where it is given"}, Writes: []string{}}, nil
}

func (f Findings) Fix(ctx context.Context, in contract.NeedInput) (contract.Fixed, error) {
	need, err := f.runnable(ctx, in)
	if err != nil {
		return contract.Fixed{}, err
	}
	says, err := f.Mac.Ask(ctx, need.Fix.Arguments["permission"])
	if err != nil {
		return contract.Fixed{}, err
	}
	return contract.Fixed{Need: need.ID, Call: need.Fix.Call, Says: says}, nil
}

// value: how many needs one machine has, for the tree that shows it beside the machine.
func (f Findings) Count(ctx context.Context, machine string) int {
	return len(f.of(ctx, machine))
}

// value: the needs of one machine, ranked, for the overview of that machine: the ones this Mac read of it.
func (f Findings) Of(ctx context.Context, machine string) []contract.Need {
	return domain.Ranked(f.of(ctx, machine))
}
