package specs_test

import (
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/extensions/example"
	"spwn.sh/specs/systems"
)

func TestTheSpecimenConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, example.Extension())
}

func TestTheSpecimenReadsItsMachine(t *testing.T) {
	system := systems.Ubuntu().With(motd())
	system.Ground.Files[message] = "welcome\n"
	dev := extensiontest.NewMachine("dev", example.Extension()).On(system)
	if exit, answered, refused := dev.Command("example", "read", "--on", "dev"); exit != 0 || answered != `{"machine":"dev","greeting":"hello","answer":"welcome","word":"welcome"}`+"\n" || refused != "" {
		t.Errorf("exit %d, answered %q, refused %q", exit, answered, refused)
	}
}
