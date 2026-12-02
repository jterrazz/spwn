package application

import (
	"context"

	"spwn.sh/core/extension"
	"spwn.sh/core/machine/overview/contract"
	"spwn.sh/core/machine/overview/internal/domain"
)

type Overviews struct {
	// invariant: what a machine needs is the needs brick's, read on this Mac and ranked there; the overview reads no
	// check itself and orders nothing.
	Needs func(ctx context.Context, machine string) []contract.Need
	// invariant: every page that says a line says it on every reading, in the order the pages were given.
	Briefs []extension.Page
}

func (o Overviews) lines(ctx context.Context, machine extension.Machine) []contract.Line {
	lines := []contract.Line{}
	for _, shown := range o.Briefs {
		if shown.Brief == nil {
			continue
		}
		says, err := shown.Brief(ctx, machine)
		if err != nil {
			lines = append(lines, domain.Unsaid(shown.ID, shown.Title, err))
			continue
		}
		lines = append(lines, contract.Line{Page: shown.ID, Title: shown.Title, Says: says})
	}
	return lines
}

func (o Overviews) Brief(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Briefs, error) {
	return contract.Briefs{Machine: machine.Name(), Lines: o.lines(ctx, machine)}, nil
}

func (o Overviews) Read(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Overview, error) {
	needs := []contract.Need{}
	if o.Needs != nil {
		needs = append(needs, o.Needs(ctx, machine.Name())...)
	}
	return contract.Overview{Machine: machine.Name(), Needs: needs, Lines: o.lines(ctx, machine)}, nil
}
