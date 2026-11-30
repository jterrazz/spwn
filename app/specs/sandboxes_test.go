package specs_test

import (
	"io"
	"os"
	"path/filepath"
	"slices"
	"testing"
)

// invariant: the sandboxes of a project write in its `sandboxes` folder and nowhere in the home: a home seeded with
// the released Spwn's whole tree, the engine of this tree open in it over a project beside it, sees a sandbox of that
// project created, renamed and deleted, each step done; then every seeded path is the same bytes with the same time of change, and
// every new path of the home lies under one of the engine's four folders.
func TestTheSandboxesLeaveTheReleasedTreeAsItWas(t *testing.T) {
	binary := build(t, root)
	home := homed(t)
	seeded(t, home)
	project := t.TempDir()
	before := inventory(t, home)
	p := place{home: home, socket: filepath.Join(home, ".local/state/spwn-next/engine.sock"), lock: filepath.Join(home, ".local/state/spwn-next/engine.lock")}
	adds := defaults(home)

	open := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, project, home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	for _, step := range []struct {
		args  []string
		holds string
	}{
		{[]string{"sandboxes", "create", "lab", "--workspace", "/srv/data", "--workspace", "notes=/srv/notes:ro"}, "lab.yaml"},
		{[]string{"sandboxes", "edit", "lab", "--name", "research"}, "research.yaml"},
		{[]string{"sandboxes", "delete", "research", "--confirm", "research"}, ""},
	} {
		if exit, _, stderr := told(t, binary, project, home, nil, step.args, adds...); exit != 0 {
			t.Fatalf("%v: exit %d\n%s", step.args, exit, stderr)
		}
		listed, err := os.ReadDir(filepath.Join(project, "sandboxes"))
		if err != nil {
			t.Fatal(err)
		}
		var names []string
		for _, each := range listed {
			names = append(names, each.Name())
		}
		if want := []string{step.holds}; step.holds == "" && len(names) != 0 || step.holds != "" && !slices.Equal(names, want) {
			t.Fatalf("%v: the project's sandboxes are %q, want %q", step.args, names, step.holds)
		}
	}
	if exit, stderr := ended(t, p.pid(t), open); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}

	for _, finding := range moved(before, inventory(t, home)) {
		t.Error(finding)
	}
}
