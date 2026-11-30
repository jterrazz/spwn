package domain_test

import (
	"testing"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
)

func TestARunningMachineCannotBeStarted(t *testing.T) {
	started, err := domain.Start(domain.Machine{Name: "dev", State: domain.Stopped})
	if err != nil || started.State != domain.Running {
		t.Errorf("a stopped machine: %+v, %v", started, err)
	}
	if _, err := domain.Start(started); failure.From(err).Mode.Code != contract.AlreadyRunning.Code {
		t.Errorf("a running machine: %v, want %s", err, contract.AlreadyRunning.Code)
	}
}

func TestAMachineIsNamedInLowercaseLettersDigitsAndDashes(t *testing.T) {
	for raw, valid := range map[string]bool{"dev": true, "build-2": true, "": false, "-dev": false, "Dev": false, "a b": false, "../etc": false, "This Mac": true, "this mac": false, "This Mac ": false} {
		if _, err := domain.Named(raw); (err == nil) != valid {
			t.Errorf("%q: %v, want valid=%v", raw, err, valid)
		}
	}
}

func TestAMachineIsFoundByItsName(t *testing.T) {
	fleet := []domain.Machine{{Name: "dev", State: domain.Stopped}}
	if machine, err := domain.Find(fleet, "dev"); err != nil || machine.Name != "dev" {
		t.Errorf("a machine of the fleet: %+v, %v", machine, err)
	}
	if _, err := domain.Find(fleet, "lab"); failure.From(err).Mode.Code != contract.NoMachine.Code {
		t.Errorf("a machine outside the fleet: %v, want %s", err, contract.NoMachine.Code)
	}
}

func TestAThirdMachineRunningMacOSIsNotStarted(t *testing.T) {
	mac := func(name string, state domain.State) domain.Machine {
		return domain.Machine{Name: name, State: state, System: domain.MacOS}
	}
	fleet := []domain.Machine{mac("one", domain.Running), mac("two", domain.Running), mac("three", domain.Stopped), {Name: "box", State: domain.Stopped, System: "linux"}}
	err := domain.Room(fleet, fleet[2])
	if failure.From(err).Mode.Code != contract.TwoMacs.Code || err.Error() != "machine.two-macs: three: one and two run" {
		t.Errorf("a third macOS: %v, want %s naming the two that run", err, contract.TwoMacs.Code)
	}
	if err := domain.Room(fleet, fleet[3]); err != nil {
		t.Errorf("a Linux machine beside two macOS: %v, want room", err)
	}
	fleet[1].State = domain.Stopped
	if err := domain.Room(fleet, fleet[2]); err != nil {
		t.Errorf("a second macOS: %v, want room", err)
	}
}

func TestARunningMachineIsNotDeleted(t *testing.T) {
	if err := domain.Deletable(domain.Machine{Name: "dev", State: domain.Running}); failure.From(err).Mode.Code != contract.Running.Code {
		t.Errorf("a running machine: %v, want %s", err, contract.Running.Code)
	}
	if err := domain.Deletable(domain.Machine{Name: "dev", State: domain.Stopped}); err != nil {
		t.Errorf("a stopped machine: %v, want it deletable", err)
	}
}
