package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/extension"
	mac "spwn.sh/core/machine/machine/specs/replaced"
)

// value: a part of the proofs whose two keys each run the program they are given, `alarm` waiting on `chores`
// though its name comes first.
func orderly() extension.Extension {
	runs := func(_ context.Context, _ extension.Machine, program string) ([]extension.Step, error) {
		return []extension.Step{extension.Writes("run "+program, []string{program})}, nil
	}
	return extension.Extension{
		Name:    "orderly",
		Summary: "A part of the proofs whose one key waits on its other.",
		Space:   extension.MachineSpace,
		Grants:  []extension.Grant{extension.RunOnMachine},
		Keys:    []extension.Key{extension.KeyOf("alarm", runs).After("chores"), extension.KeyOf("chores", runs)},
	}
}

// invariant: what a key of an extension waits on crosses the engine to the Machinefile: in a program composed whole,
// the plan puts the key waited on first, though its name comes after. On a machine the released Spwn runs the apply
// is refused before anything runs; what a failed key does to the key that waits is the Machinefile's own proof
// (core/machine/machinefile/specs/waits_test.go).
func TestAKeyOfAnExtensionThatWaitsOnAFailedKeyIsNotRun(t *testing.T) {
	on := world(t)
	rung := filepath.Join(t.TempDir(), "rung")
	released := mac.Programs(t, on.source.Variables["HOME"], map[string]string{"dev": "running"}, map[string]string{"ring": "echo rung > '" + rung + "'\n", "shout": "exit 1\n"})
	on.source.Variables["PATH"] = released + ":/usr/bin:/bin"
	if err := os.WriteFile(filepath.Join(on.world.Project, "Machinefile"), []byte("alarm: ring\nchores: shout\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	parts := []extension.Extension{orderly()}
	_, planned, refused := run(t, on, parts, "machinefile", "plan", "--on", "dev", "Machinefile")
	shout, ring := strings.Index(planned, "run shout"), strings.Index(planned, "run ring")
	if refused != "" || shout < 0 || ring < shout {
		t.Fatalf("the plan does not put the key waited on first: %s %s", planned, refused)
	}
	exit, _, refused := run(t, on, parts, "machinefile", "apply", "--on", "dev", "--yes", "Machinefile")
	if exit != 2 || refused != "extension.released: machinefile.apply" {
		t.Errorf("an apply on a machine the released Spwn runs: exit %d, refused %q", exit, refused)
	}
	if _, err := os.Stat(rung); !os.IsNotExist(err) {
		t.Errorf("a key ran: %v", err)
	}
}
