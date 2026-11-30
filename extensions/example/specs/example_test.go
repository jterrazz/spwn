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
	if exit, stdout, stderr := dev.Command("example", "read", "dev"); exit != 0 || stdout != "machine: dev\ngreeting: hello\nanswer: welcome\nword: welcome\n" || stderr != "" {
		t.Errorf("exit %d, stdout %q, stderr %q", exit, stdout, stderr)
	}
}
