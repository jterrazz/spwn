package extensiontest_test

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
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

func TestAHomedMachineOnASystemHasThatFolderAsTheHomeItsModelsAnswerFrom(t *testing.T) {
	for _, system := range systems.All() {
		root := t.TempDir()
		if err := os.WriteFile(filepath.Join(root, ".gitconfig"), []byte("[user]\n\tname = Ada\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		for order, machine := range []*extensiontest.Machine{
			extensiontest.NewMachine(extension.ThisMac, example.Extension()).On(system).Homed(root),
			extensiontest.NewMachine(extension.ThisMac, example.Extension()).Homed(root).On(system),
		} {
			if ran, err := machine.Run(context.Background(), "printenv", "HOME"); err != nil || ran.Output != root+"\n" {
				t.Errorf("%s, order %d: the home: %+v, %v, want %s", system.Name, order, ran, err, root)
			}
			if ran, err := machine.Run(context.Background(), "git", "config", "--global", "--get", "user.name"); err != nil || ran.Output != "Ada\n" {
				t.Errorf("%s, order %d: a file laid in the home: %+v, %v", system.Name, order, ran, err)
			}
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
