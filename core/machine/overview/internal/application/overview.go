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
