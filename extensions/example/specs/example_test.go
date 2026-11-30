package specs_test

import (
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/extensions/example"
)

func TestTheSpecimenConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, example.Extension())
}

func TestTheSpecimenReadsItsMachine(t *testing.T) {
	dev := extensiontest.NewMachine("dev", example.Extension()).Answer("welcome\n", 0, "motd")
	if exit, answered, refused := dev.Command("example", "read", "dev"); exit != 0 || answered != `{"machine":"dev","greeting":"hello","answer":"welcome","word":"welcome"}`+"\n" || refused != "" {
		t.Errorf("exit %d, answered %q, refused %q", exit, answered, refused)
	}
}
