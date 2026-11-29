package application

import (
	"context"

	"spwn.sh/core/extension"
	"spwn.sh/core/machine/overview/contract"
	"spwn.sh/core/machine/overview/internal/domain"
)

type Overviews struct {
	// invariant: every check the program was given is read on every reading, in the order it was given; no check
	// is known here by name.
	Checks []extension.Check
	// invariant: every glance the program was given says its line on every reading, in the order it was given.
	Glances []extension.Glance
}

func (o Overviews) Glance(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Glances, error) {
	glances := contract.Glances{Machine: machine.Name(), Lines: []contract.Line{}}
	for _, glance := range o.Glances {
		says, err := glance.Read(ctx, machine)
		if err != nil {
			glances.Lines = append(glances.Lines, domain.Unsaid(glance.Name, glance.Title, err))
			continue
		}
		glances.Lines = append(glances.Lines, contract.Line{Glance: glance.Name, Title: glance.Title, Says: says})
	}
	return glances, nil
}

func (o Overviews) Read(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Overview, error) {
	overview := contract.Overview{Machine: machine.Name(), Findings: []contract.Finding{}}
	for _, check := range o.Checks {
		found, err := check.Read(ctx, machine)
		if err != nil {
			overview.Findings = append(overview.Findings, domain.Unread(check.Name, err))
			continue
		}
		for _, finding := range found {
			overview.Findings = append(overview.Findings, contract.Finding{Check: check.Name, Says: finding.Says, Repair: finding.Repair})
		}
	}
	return overview, nil
}
