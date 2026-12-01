package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core"
	"spwn.sh/core/kernel/command"
)

// invariant: while the released Spwn holds a machine, no call of a brick places work on it: an agent is not started
// there, so a workflow that names it is not run, a sandbox there is not entered, and a project of This Mac is not
// applied over the record the released Spwn's own apply keeps. Each is refused before its handler runs, in the one
// sentence of every call that acts; the project's documents are still written.
func TestNoBrickPlacesWorkOnAMachineTheReleasedSpwnHolds(t *testing.T) {
	on := world(t)
	composed, err := core.Over(on.source, on.clock, on.world)
	if err != nil {
		t.Fatal(err)
	}
	t.Chdir(on.memory)
	folder, err := os.Open(on.memory)
	if err != nil {
		t.Fatal(err)
	}
	defer folder.Close()
	closed, err := composed.Remember(context.Background(), int(folder.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	defer closed()
	program := command.Program{Name: "spwn", Calls: slices.Concat(composed.Calls, core.Agents(composed, nil, composed.Project))}
	ask := func(args ...string) (int, string, string) {
		exit, answered, refused := program.Told(context.Background(), args)
		return int(exit), answered, refused
	}
	if exit, _, refused := ask("agents", "create", "ada"); exit != 0 {
		t.Fatalf("an agent is a document of the project, written beside the released Spwn: exit %d, %s", exit, refused)
	}
	if err := os.WriteFile(filepath.Join(on.world.Project, "spwn.yaml"), []byte("name: site\nharness: claude-code\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(on.world.Project, "workflows"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(on.world.Project, "workflows", "nightly.yaml"), []byte("kind: workflow\nagent: ada\nmachine: dev\non: {clock: '0 6 * * *'}\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		args    []string
		refused string
	}{
		{[]string{"agents", "start", "ada", "dev"}, "extension.released: agents.start"},
		{[]string{"agents", "start", "ada", "lab"}, "extension.released: agents.start"},
		{[]string{"workflows", "run", "nightly"}, "workflow.not-placed: dev: extension.released: agents.start"},
		{[]string{"sandboxes", "enter", "box", "--on", "dev"}, "extension.released: sandboxes.enter"},
		{[]string{"projects", "apply", "--yes"}, "extension.released: projects.apply"},
	} {
		exit, answered, refused := ask(c.args...)
		if exit != 2 || answered != "" || refused != c.refused {
			t.Errorf("%v beside the released Spwn: exit %d, answered %q, refused %q; want %q", c.args, exit, answered, refused, c.refused)
		}
	}
	if _, err := os.Stat(filepath.Join(on.world.Project, ".spwn")); !os.IsNotExist(err) {
		t.Errorf("a refused apply wrote the project's state: %v", err)
	}
	if exit, _, refused := ask("sandboxes", "enter", "box", "--on", "ghost"); exit != 2 || !strings.Contains(refused, "ghost") || strings.Contains(refused, "released") {
		t.Errorf("a sandbox on a machine the fleet does not have: exit %d, refused %q; want the brick's own words", exit, refused)
	}
}
