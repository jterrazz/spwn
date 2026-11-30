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
// a step of the key waited on that fails stops the key that waits, which never runs and is said with what it waited on.
func TestAKeyOfAnExtensionThatWaitsOnAFailedKeyIsNotRun(t *testing.T) {
	on := world(t)
	rung := filepath.Join(t.TempDir(), "rung")
	released := mac.Programs(t, on.source.Variables["HOME"], map[string]string{"dev": "running"}, map[string]string{"ring": "echo rung > '" + rung + "'\n", "shout": "exit 1\n"})
	on.source.Variables["PATH"] = released + ":/usr/bin:/bin"
	if err := os.WriteFile(filepath.Join(on.world.Project, "Machinefile"), []byte("alarm: ring\nchores: shout\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	parts := []extension.Extension{orderly()}
	_, _, refused := run(t, on, parts, "machinefile", "apply", "--on", "dev", "--yes", "Machinefile")
	digest, _, shown := strings.Cut(strings.TrimPrefix(refused, "machinefile.unseen: "), ",")
	if !shown || !strings.HasPrefix(refused, "machinefile.unseen: ") {
		t.Fatalf("no plan was shown: %s", refused)
	}
	exit, _, refused := run(t, on, parts, "machinefile", "apply", "--on", "dev", "--yes", "Machinefile", "--seen", digest)
	if want := "machinefile.step-failed: chores: run shout (exit 1); alarm: 1 step(s) not run, waiting on chores"; exit != 1 || refused != want {
		t.Errorf("an apply whose waited key fails: exit %d, refused %q; want 1 and %q", exit, refused, want)
	}
	if _, err := os.Stat(rung); !os.IsNotExist(err) {
		t.Errorf("the key that waits ran: %v", err)
	}
}
