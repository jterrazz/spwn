package extensiontest_test

import (
	"context"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/extensions/example"
	"spwn.sh/specs/systems"
)

func TestAMachineOnASystemAnswersWhatItsModelsSayFromTheStateItsRunsLeave(t *testing.T) {
	for _, system := range systems.All() {
		machine := extensiontest.NewMachine("dev", example.Extension()).On(system)
		if ran, err := machine.Run(context.Background(), "git", "config", "--global", "user.name", "Ada"); err != nil || ran.Exit != 0 || ran.Output != "" {
			t.Fatalf("%s: set: %+v, %v", system.Name, ran, err)
		}
		ran, err := machine.Run(context.Background(), "git", "config", "--global", "--get", "user.name")
		if err != nil || ran.Exit != 0 || ran.Output != "Ada\n" {
			t.Fatalf("%s: get: %+v, %v", system.Name, ran, err)
		}
		if want := []string{"git config --global user.name Ada", "git config --global --get user.name"}; len(machine.Ran) != 2 || machine.Ran[0] != want[0] || machine.Ran[1] != want[1] {
			t.Fatalf("%s: ran %q", system.Name, machine.Ran)
		}
	}
}

func TestAMachineOnASystemRefusesARunNoCaseHasSaid(t *testing.T) {
	machine := extensiontest.NewMachine("dev", example.Extension()).On(systems.Ubuntu())
	_, err := machine.Run(context.Background(), "motd")
	if err == nil || err.Error() != "nobody has proven what `motd` answers on ubuntu-24.04: add a case" {
		t.Fatalf("an unproven run: %v", err)
	}
}
