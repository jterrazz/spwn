package domain_test

import (
	"testing"

	"spwn.sh/core/agent/agent/contract"
	"spwn.sh/core/agent/agent/internal/domain"
	"spwn.sh/core/kernel/failure"
)

func TestAnAgentWorksOnlyOnARunningMachine(t *testing.T) {
	placed, err := domain.Place("ada", domain.Machine{Name: "dev", Running: true})
	if err != nil || placed != (contract.Placement{Agent: "ada", Machine: "dev"}) {
		t.Errorf("a running machine: %+v, %v", placed, err)
	}
	if _, err := domain.Place("ada", domain.Machine{Name: "dev"}); failure.From(err).Mode.Code != contract.MachineStopped.Code {
		t.Errorf("a stopped machine: %v, want %s", err, contract.MachineStopped.Code)
	}
}
