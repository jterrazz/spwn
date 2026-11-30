package specs_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/agent/sandbox"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

// value: a project made for one run, its files laid from outside, and the calls of the brick on it, through the
// real door.
type project struct {
	t    *testing.T
	root string
	open func(root string) (system.Files, error)
}

func newProject(t *testing.T) project {
	return project{t: t, root: t.TempDir(), open: contracttest.Door}
}

func (p project) at(name string) string { return filepath.Join(p.root, filepath.FromSlash(name)) }

func (p project) lay(name, body string) {
	p.t.Helper()
	if err := os.MkdirAll(filepath.Dir(p.at(name)), 0o755); err != nil {
		p.t.Fatal(err)
	}
	if err := os.WriteFile(p.at(name), []byte(body), 0o644); err != nil {
		p.t.Fatal(err)
	}
}

func (p project) holds(name string) string {
	data, err := os.ReadFile(p.at(name))
	if err != nil {
		return "<absent>"
	}
	return string(data)
}

// value: a sandbox as `sandboxes create` lays one.
func (p project) sandbox(name string) {
	p.lay("sandboxes/"+name+".yaml", "kind: sandbox\nagents:\n    - neo\n")
}

// value: the agents the project has.
func known(_ context.Context, agent string) (bool, error) {
	return agent == "neo" || agent == "trinity", nil
}

// value: the machines of the host: `build`; the fleet of `lost` does not read.
func there(_ context.Context, machine string) (bool, error) {
	if machine == "lost" {
		return false, errors.New("the fleet does not answer")
	}
	return machine == "build", nil
}

// value: a sandbox on the machine `build`.
func (p project) built(name string) {
	p.lay("sandboxes/"+name+".yaml", "kind: sandbox\nmachine: build\nagents:\n    - neo\n")
}

func (p project) told(args ...string) (failure.Exit, string, string) {
	whose := func(context.Context) (string, error) { return "", nil }
	if strings.HasPrefix(p.root, "!") {
		whose = func(context.Context) (string, error) { return "", errors.New("the project's file does not read") }
	}
	program := command.Program{Name: "spwn", Calls: sandbox.Compose(strings.TrimPrefix(p.root, "!"), p.open, whose, known, there)}
	exit, answered, refused := program.Told(context.Background(), args)
	root := strings.TrimPrefix(p.root, "!")
	return exit, strings.ReplaceAll(answered, root, "<project>"), strings.ReplaceAll(refused, root, "<project>")
}

// value: a door that refuses what is on the way, as a link is refused, or fails.
func refusing(mode failure.Mode) func(string) (system.Files, error) {
	return func(root string) (system.Files, error) { return nil, mode.Of(root) }
}

func unsafe(p *project) { p.open = refusing(system.Link) }
func broken(p *project) {
	p.open = func(string) (system.Files, error) { return nil, errors.New("the disk is gone") }
}
func nothing(*project) {}

// invariant: every declared outcome of every call of the sandboxes, once, through the command derived from its
// declaration, over the folder of a project and the real door. `enter` and `logs` have no success: nothing starts
// an agent in a sandbox yet, so a sandbox that is there does not run.
func TestEveryDeclaredOutcomeOfTheSandboxes(t *testing.T) {
	for _, each := range []struct {
		call, outcome     string
		lay               func(*project)
		args              []string
		exit              failure.Exit
		answered, refused string
	}{
		{"sandboxes.list", "done", func(p *project) { p.sandbox("lab") }, []string{"sandboxes", "list"}, 0,
			`{"sandboxes":[{"name":"lab","agents":["neo"],"runs":false,"file":"<project>/sandboxes/lab.yaml"}]}` + "\n", ""},
		{"sandboxes.list", "sandbox.unsafe", unsafe, []string{"sandboxes", "list"}, 2, "", "sandbox.unsafe: <project>: system.link: <project>"},
		{"sandboxes.list", "sandbox.files-failed", func(p *project) { p.root = "!" + p.root }, []string{"sandboxes", "list"}, 1, "", "sandbox.files-failed: <project>: the project's file does not read"},
		{"sandboxes.show", "done", func(p *project) {
			p.lay("sandboxes/lab.yaml", "kind: sandbox\nagents: [neo, ada]\nworkspaces:\n    - {name: data, path: /srv/data, read-only: true}\n")
		}, []string{"sandboxes", "show", "lab"}, 0,
			`{"name":"lab","agents":["neo","ada"],"lead":"neo","workspaces":[{"name":"data","path":"/srv/data","readOnly":true}],"runs":false,"file":"<project>/sandboxes/lab.yaml"}` + "\n", ""},
		{"sandboxes.show", "sandbox.bad-name", nothing, []string{"sandboxes", "show", "Lab"}, 2, "", "sandbox.bad-name: Lab"},
		{"sandboxes.show", "sandbox.not-found", func(p *project) { p.lay("sandboxes/lab.yaml", "kind: skill\n") }, []string{"sandboxes", "show", "lab"}, 2, "", "sandbox.not-found: lab"},
		{"sandboxes.show", "sandbox.unsafe", unsafe, []string{"sandboxes", "show", "lab"}, 2, "", "sandbox.unsafe: <project>: system.link: <project>"},
		{"sandboxes.show", "sandbox.files-failed", broken, []string{"sandboxes", "show", "lab"}, 1, "", "sandbox.files-failed: <project>: the disk is gone"},
		{"sandboxes.create", "done", nothing, []string{"sandboxes", "create", "lab", "--agent", "neo", "--workspace", "data=/srv/data:ro", "--workspace", "/srv/work"}, 0,
			`{"name":"lab","agents":["neo"],"lead":"neo","workspaces":[{"name":"data","path":"/srv/data","readOnly":true},{"name":"work","path":"/srv/work","readOnly":false}],"runs":false,"file":"<project>/sandboxes/lab.yaml"}` + "\n", ""},
		{"sandboxes.create", "sandbox.bad-name", nothing, []string{"sandboxes", "create", "delete"}, 2, "", "sandbox.bad-name: delete"},
		{"sandboxes.create", "sandbox.exists", func(p *project) { p.sandbox("lab") }, []string{"sandboxes", "create", "lab"}, 2, "", "sandbox.exists: lab"},
		{"sandboxes.create", "sandbox.no-agent", nothing, []string{"sandboxes", "create", "lab", "--agent", "neo", "--agent", "ghost"}, 2, "", "sandbox.no-agent: ghost"},
		{"sandboxes.create", "sandbox.bad-workspace", nothing, []string{"sandboxes", "create", "lab", "--workspace", "data=../up"}, 2, "", "sandbox.bad-workspace: data=../up"},
		{"sandboxes.create", "sandbox.unsafe", unsafe, []string{"sandboxes", "create", "lab"}, 2, "", "sandbox.unsafe: <project>: system.link: <project>"},
		{"sandboxes.create", "sandbox.files-failed", broken, []string{"sandboxes", "create", "lab"}, 1, "", "sandbox.files-failed: <project>: the disk is gone"},
		{"sandboxes.enter", "sandbox.bad-name", nothing, []string{"sandboxes", "enter", "a/b"}, 2, "", "sandbox.bad-name: a/b"},
		{"sandboxes.enter", "sandbox.not-found", nothing, []string{"sandboxes", "enter", "lab"}, 2, "", "sandbox.not-found: lab"},
		{"sandboxes.enter", "sandbox.not-running", func(p *project) { p.sandbox("lab") }, []string{"sandboxes", "enter", "lab"}, 2, "", "sandbox.not-running: lab"},
		{"sandboxes.enter", "sandbox.unsafe", unsafe, []string{"sandboxes", "enter", "lab"}, 2, "", "sandbox.unsafe: <project>: system.link: <project>"},
		{"sandboxes.enter", "sandbox.files-failed", broken, []string{"sandboxes", "enter", "lab"}, 1, "", "sandbox.files-failed: <project>: the disk is gone"},
		{"sandboxes.logs", "sandbox.bad-name", nothing, []string{"sandboxes", "logs", ".."}, 2, "", "sandbox.bad-name: .."},
		{"sandboxes.logs", "sandbox.bad-lines", func(p *project) { p.sandbox("lab") }, []string{"sandboxes", "logs", "lab", "-n", "many"}, 2, "", "sandbox.bad-lines: many"},
		{"sandboxes.logs", "sandbox.not-found", nothing, []string{"sandboxes", "logs", "lab"}, 2, "", "sandbox.not-found: lab"},
		{"sandboxes.logs", "sandbox.not-running", func(p *project) { p.sandbox("lab") }, []string{"sandboxes", "logs", "lab", "--follow"}, 2, "", "sandbox.not-running: lab"},
		{"sandboxes.logs", "sandbox.unsafe", unsafe, []string{"sandboxes", "logs", "lab"}, 2, "", "sandbox.unsafe: <project>: system.link: <project>"},
		{"sandboxes.logs", "sandbox.files-failed", broken, []string{"sandboxes", "logs", "lab"}, 1, "", "sandbox.files-failed: <project>: the disk is gone"},
		{"sandboxes.edit", "done", func(p *project) { p.sandbox("lab") }, []string{"sandboxes", "edit", "lab", "--name", "research"}, 0,
			`{"name":"research","agents":["neo"],"lead":"neo","workspaces":[],"runs":false,"file":"<project>/sandboxes/research.yaml"}` + "\n", ""},
		{"sandboxes.edit", "sandbox.bad-name", func(p *project) { p.sandbox("lab") }, []string{"sandboxes", "edit", "lab", "--name", "Re"}, 2, "", "sandbox.bad-name: Re"},
		{"sandboxes.edit", "sandbox.not-found", nothing, []string{"sandboxes", "edit", "lab", "--name", "research"}, 2, "", "sandbox.not-found: lab"},
		{"sandboxes.edit", "sandbox.exists", func(p *project) { p.sandbox("lab"); p.sandbox("research") }, []string{"sandboxes", "edit", "lab", "--name", "research"}, 2, "", "sandbox.exists: research"},
		{"sandboxes.edit", "sandbox.unsafe", unsafe, []string{"sandboxes", "edit", "lab", "--name", "research"}, 2, "", "sandbox.unsafe: <project>: system.link: <project>"},
		{"sandboxes.edit", "sandbox.files-failed", broken, []string{"sandboxes", "edit", "lab", "--name", "research"}, 1, "", "sandbox.files-failed: <project>: the disk is gone"},
		{"sandboxes.delete", "done", func(p *project) { p.sandbox("lab") }, []string{"sandboxes", "delete", "lab", "--confirm", "lab"}, 0, `{"name":"lab"}` + "\n", ""},
		{"sandboxes.delete", "sandbox.bad-name", nothing, []string{"sandboxes", "delete", "..", "--confirm", ".."}, 2, "", "sandbox.bad-name: .."},
		{"sandboxes.delete", "sandbox.not-found", nothing, []string{"sandboxes", "delete", "lab", "--confirm", "lab"}, 2, "", "sandbox.not-found: lab"},
		{"sandboxes.delete", "sandbox.unsafe", unsafe, []string{"sandboxes", "delete", "lab", "--confirm", "lab"}, 2, "", "sandbox.unsafe: <project>: system.link: <project>"},
		{"sandboxes.delete", "sandbox.files-failed", broken, []string{"sandboxes", "delete", "lab", "--confirm", "lab"}, 1, "", "sandbox.files-failed: <project>: the disk is gone"},
		{"sandboxes.list", "sandbox.no-machine", nothing, []string{"sandboxes", "list", "--on", "ghost"}, 2, "", "sandbox.no-machine: ghost"},
		{"sandboxes.list", "sandbox.fleet-failed", nothing, []string{"sandboxes", "list", "--on", "lost"}, 1, "", "sandbox.fleet-failed: lost: the fleet does not answer"},
		{"sandboxes.show", "sandbox.no-machine", nothing, []string{"sandboxes", "show", "lab", "--on", "ghost"}, 2, "", "sandbox.no-machine: ghost"},
		{"sandboxes.show", "sandbox.fleet-failed", nothing, []string{"sandboxes", "show", "lab", "--on", "lost"}, 1, "", "sandbox.fleet-failed: lost: the fleet does not answer"},
		{"sandboxes.create", "sandbox.no-machine", nothing, []string{"sandboxes", "create", "lab", "--on", "ghost"}, 2, "", "sandbox.no-machine: ghost"},
		{"sandboxes.create", "sandbox.fleet-failed", nothing, []string{"sandboxes", "create", "lab", "--on", "lost"}, 1, "", "sandbox.fleet-failed: lost: the fleet does not answer"},
		{"sandboxes.enter", "sandbox.no-machine", nothing, []string{"sandboxes", "enter", "lab", "--on", "ghost"}, 2, "", "sandbox.no-machine: ghost"},
		{"sandboxes.enter", "sandbox.fleet-failed", nothing, []string{"sandboxes", "enter", "lab", "--on", "lost"}, 1, "", "sandbox.fleet-failed: lost: the fleet does not answer"},
		{"sandboxes.logs", "sandbox.no-machine", nothing, []string{"sandboxes", "logs", "lab", "--on", "ghost"}, 2, "", "sandbox.no-machine: ghost"},
		{"sandboxes.logs", "sandbox.fleet-failed", nothing, []string{"sandboxes", "logs", "lab", "--on", "lost"}, 1, "", "sandbox.fleet-failed: lost: the fleet does not answer"},
		{"sandboxes.edit", "sandbox.no-machine", nothing, []string{"sandboxes", "edit", "lab", "--name", "research", "--on", "ghost"}, 2, "", "sandbox.no-machine: ghost"},
		{"sandboxes.edit", "sandbox.fleet-failed", nothing, []string{"sandboxes", "edit", "lab", "--name", "research", "--on", "lost"}, 1, "", "sandbox.fleet-failed: lost: the fleet does not answer"},
		{"sandboxes.delete", "sandbox.no-machine", nothing, []string{"sandboxes", "delete", "lab", "--confirm", "lab", "--on", "ghost"}, 2, "", "sandbox.no-machine: ghost"},
		{"sandboxes.delete", "sandbox.fleet-failed", nothing, []string{"sandboxes", "delete", "lab", "--confirm", "lab", "--on", "lost"}, 1, "", "sandbox.fleet-failed: lost: the fleet does not answer"},
	} {
		p := newProject(t)
		each.lay(&p)
		if exit, answered, refused := p.told(each.args...); exit != each.exit || answered != each.answered || refused != each.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", each.call, each.outcome, exit, each.exit, answered, each.answered, refused, each.refused)
		}
	}
}

// invariant: a delete runs only on the sandbox's name typed again: `--yes` alone, no word at all, or another name
// deletes nothing, and the file stays to the byte.
func TestYesAloneDeletesNoSandbox(t *testing.T) {
	for _, args := range [][]string{
		{"sandboxes", "delete", "lab", "--yes"},
		{"sandboxes", "delete", "lab"},
		{"sandboxes", "delete", "lab", "--confirm", "research"},
	} {
		p := newProject(t)
		p.sandbox("lab")
		before := p.holds("sandboxes/lab.yaml")
		if exit, answered, _ := p.told(args...); exit == 0 || answered != "" {
			t.Errorf("%v: exit %d, answered %q, want a refusal", args, exit, answered)
		}
		if after := p.holds("sandboxes/lab.yaml"); after != before {
			t.Errorf("%v: the file changed: %q, was %q", args, after, before)
		}
	}
}

// invariant: the example the help of `sandboxes create` prints runs as printed, word for word, and makes the sandbox
// it shows: both agents, the first leading, and the folder read only.
func TestTheCreateExampleRunsAsItsHelpPrintsIt(t *testing.T) {
	p := newProject(t)
	_, help, _ := p.told("sandboxes", "create", "--help")
	_, example, found := strings.Cut(help, "\nExample\n  spwn ")
	example, _, _ = strings.Cut(example, "\n")
	if !found || example == "" {
		t.Fatalf("the help prints no example:\n%s", help)
	}
	exit, answered, refused := p.told(strings.Fields(example)...)
	want := `{"name":"lab","machine":"build","agents":["neo","trinity"],"lead":"neo","workspaces":[{"name":"data","path":"/srv/data","readOnly":true}],"runs":false,"file":"<project>/sandboxes/lab.yaml"}` + "\n"
	if exit != 0 || answered != want {
		t.Errorf("spwn %s:\n exit %d, refused %q\n answered %q\n     want %q", example, exit, refused, answered, want)
	}
}

// invariant: a new sandbox and a renamed one land as a file of their own, `kind: sandbox`, and a rename leaves no
// file under the old name.
func TestASandboxIsAFileOfTheProject(t *testing.T) {
	p := newProject(t)
	if exit, _, refused := p.told("sandboxes", "create", "lab", "--agent", "neo", "--workspace", "/srv/data"); exit != 0 {
		t.Fatalf("create: %d %s", exit, refused)
	}
	want := "kind: sandbox\nagents:\n    - neo\nworkspaces:\n    - name: data\n      path: /srv/data\n"
	if got := p.holds("sandboxes/lab.yaml"); got != want {
		t.Errorf("the file:\n%s\nwant:\n%s", got, want)
	}
	if exit, _, refused := p.told("sandboxes", "edit", "lab", "--name", "research"); exit != 0 {
		t.Fatalf("edit: %d %s", exit, refused)
	}
	if p.holds("sandboxes/lab.yaml") != "<absent>" || p.holds("sandboxes/research.yaml") != want {
		t.Errorf("after the rename: lab %q, research %q", p.holds("sandboxes/lab.yaml"), p.holds("sandboxes/research.yaml"))
	}
}

// invariant: each command of the sandboxes acts on the machine `--on` names, and on This Mac without it: a sandbox
// made on a machine says it in its file, is listed, shown, entered, followed, renamed and deleted there alone, and is
// not found on This Mac; one of This Mac is not found on the machine.
func TestEachSandboxCommandActsOnTheMachineOnNames(t *testing.T) {
	both := func(p *project) { p.sandbox("lab"); p.built("ci") }
	for _, each := range []struct {
		lay               func(*project)
		args              []string
		exit              failure.Exit
		answered, refused string
	}{
		{both, []string{"sandboxes", "list", "--on", "build"}, 0,
			`{"sandboxes":[{"name":"ci","agents":["neo"],"runs":false,"file":"<project>/sandboxes/ci.yaml"}],"machine":"build"}` + "\n", ""},
		{both, []string{"sandboxes", "list"}, 0,
			`{"sandboxes":[{"name":"lab","agents":["neo"],"runs":false,"file":"<project>/sandboxes/lab.yaml"}]}` + "\n", ""},
		{both, []string{"sandboxes", "show", "ci", "--on", "build"}, 0,
			`{"name":"ci","machine":"build","agents":["neo"],"lead":"neo","workspaces":[],"runs":false,"file":"<project>/sandboxes/ci.yaml"}` + "\n", ""},
		{both, []string{"sandboxes", "show", "ci"}, 2, "", "sandbox.not-found: ci"},
		{both, []string{"sandboxes", "show", "lab", "--on", "build"}, 2, "", "sandbox.not-found: lab"},
		{nothing, []string{"sandboxes", "create", "ci", "--agent", "neo", "--on", "build"}, 0,
			`{"name":"ci","machine":"build","agents":["neo"],"lead":"neo","workspaces":[],"runs":false,"file":"<project>/sandboxes/ci.yaml"}` + "\n", ""},
		{both, []string{"sandboxes", "enter", "ci", "--on", "build"}, 2, "", "sandbox.not-running: ci"},
		{both, []string{"sandboxes", "enter", "ci"}, 2, "", "sandbox.not-found: ci"},
		{both, []string{"sandboxes", "logs", "ci", "--on", "build"}, 2, "", "sandbox.not-running: ci"},
		{both, []string{"sandboxes", "logs", "ci"}, 2, "", "sandbox.not-found: ci"},
		{both, []string{"sandboxes", "edit", "ci", "--name", "nightly", "--on", "build"}, 0,
			`{"name":"nightly","machine":"build","agents":["neo"],"lead":"neo","workspaces":[],"runs":false,"file":"<project>/sandboxes/nightly.yaml"}` + "\n", ""},
		{both, []string{"sandboxes", "edit", "ci", "--name", "nightly"}, 2, "", "sandbox.not-found: ci"},
		{both, []string{"sandboxes", "delete", "ci", "--confirm", "ci", "--on", "build"}, 0, `{"name":"ci"}` + "\n", ""},
		{both, []string{"sandboxes", "delete", "ci", "--confirm", "ci"}, 2, "", "sandbox.not-found: ci"},
	} {
		p := newProject(t)
		each.lay(&p)
		if exit, answered, refused := p.told(each.args...); exit != each.exit || answered != each.answered || refused != each.refused {
			t.Errorf("%v:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", each.args, exit, each.exit, answered, each.answered, refused, each.refused)
		}
	}
	p := newProject(t)
	if exit, _, refused := p.told("sandboxes", "create", "ci", "--agent", "neo", "--on", "build"); exit != 0 {
		t.Fatalf("create on build: %d %s", exit, refused)
	}
	if got, want := p.holds("sandboxes/ci.yaml"), "kind: sandbox\nmachine: build\nagents:\n    - neo\n"; got != want {
		t.Errorf("the file of a sandbox on build:\n%s\nwant:\n%s", got, want)
	}
}
