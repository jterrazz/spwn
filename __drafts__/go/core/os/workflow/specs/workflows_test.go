package specs_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/os/workflow"
)

// value: a project made for one run, its files laid from outside, the machines that run, and what was placed.
type project struct {
	t       *testing.T
	root    string
	open    func(root string) (system.Files, error)
	placed  []string
	running string
}

func newProject(t *testing.T) *project {
	return &project{t: t, root: t.TempDir(), open: contracttest.Door, running: "dev"}
}

func (p *project) lay(name, body string) {
	p.t.Helper()
	at := filepath.Join(p.root, filepath.FromSlash(name))
	if err := os.MkdirAll(filepath.Dir(at), 0o755); err != nil {
		p.t.Fatal(err)
	}
	if err := os.WriteFile(at, []byte(body), 0o644); err != nil {
		p.t.Fatal(err)
	}
}

// value: the one agent the project has.
func known(_ context.Context, agent string) (bool, error) { return agent == "neo", nil }

// value: the project the folder is.
func whose(context.Context) (string, error) { return "site", nil }

// value: a machine refuses a placing as the agent brick does when it is not running.
var stopped = failure.Mode{Code: "agent.machine-stopped", Type: failure.Refused, When: "the machine is not running", Repair: "start it"}

func (p *project) told(args ...string) (failure.Exit, string, string) {
	place := func(_ context.Context, agent, machine string) error {
		if machine != p.running {
			return stopped.Of(machine)
		}
		p.placed = append(p.placed, agent+"@"+machine)
		return nil
	}
	program := command.Program{Name: "spwn", Calls: workflow.Compose(p.root, p.open, whose, known, place)}
	exit, answered, refused := program.Told(context.Background(), args)
	return exit, strings.ReplaceAll(answered, p.root, "<project>"), strings.ReplaceAll(refused, p.root, "<project>")
}

const nightly = "kind: workflow\nagent: neo\nmachine: dev\non: {clock: '0 6 * * *'}\ntask: write the report\n"

// invariant: every declared outcome of `workflows run`, once, through the command derived from its declaration, over
// the folder of a project and the real door; a refused run places nothing.
func TestEveryDeclaredOutcomeOfARun(t *testing.T) {
	for _, each := range []struct {
		outcome           string
		lay               func(*project)
		args              []string
		exit              failure.Exit
		answered, refused string
		placed            string
	}{
		{"done by a clock", func(p *project) { p.lay("workflows/nightly.yaml", nightly) }, []string{"workflows", "run", "nightly"}, 0,
			`{"workflow":"nightly","fired":"hand","trigger":"clock 0 6 * * *","agent":"neo","machine":"dev","file":"<project>/workflows/nightly.yaml"}` + "\n", "", "neo@dev"},
		{"done by a watch", func(p *project) {
			p.lay("workflows/inbox.yaml", "kind: workflow\nagent: neo\nmachine: dev\non: {watch: inbox/new}\n")
		}, []string{"workflows", "run", "inbox"}, 0,
			`{"workflow":"inbox","fired":"hand","trigger":"watch inbox/new","agent":"neo","machine":"dev","file":"<project>/workflows/inbox.yaml"}` + "\n", "", "neo@dev"},
		{"workflow.bad-name", func(*project) {}, []string{"workflows", "run", "run"}, 2, "", "workflow.bad-name: run", ""},
		{"workflow.not-found", func(*project) {}, []string{"workflows", "run", "nightly"}, 2, "", "workflow.not-found: nightly", ""},
		{"workflow.not-found, another kind", func(p *project) { p.lay("workflows/nightly.yaml", "kind: sandbox\n") }, []string{"workflows", "run", "nightly"}, 2, "", "workflow.not-found: nightly", ""},
		{"workflow.not-found, a file that does not read", func(p *project) { p.lay("workflows/nightly.yaml", "kind: [") }, []string{"workflows", "run", "nightly"}, 2, "", "workflow.not-found: nightly", ""},
		{"workflow.bad-trigger, a watch that climbs", func(p *project) {
			p.lay("workflows/nightly.yaml", "kind: workflow\nagent: neo\nmachine: dev\non: {watch: ../outside}\n")
		}, []string{"workflows", "run", "nightly"}, 2, "", "workflow.bad-trigger: nightly", ""},
		{"workflow.bad-trigger, an absolute watch", func(p *project) {
			p.lay("workflows/nightly.yaml", "kind: workflow\nagent: neo\nmachine: dev\non: {watch: /srv/inbox}\n")
		}, []string{"workflows", "run", "nightly"}, 2, "", "workflow.bad-trigger: nightly", ""},
		{"workflow.bad-trigger, two", func(p *project) {
			p.lay("workflows/nightly.yaml", "kind: workflow\nagent: neo\nmachine: dev\non: {clock: '@daily', watch: inbox}\n")
		}, []string{"workflows", "run", "nightly"}, 2, "", "workflow.bad-trigger: nightly", ""},
		{"workflow.bad-trigger, none", func(p *project) { p.lay("workflows/nightly.yaml", "kind: workflow\nagent: neo\nmachine: dev\n") }, []string{"workflows", "run", "nightly"}, 2, "", "workflow.bad-trigger: nightly", ""},
		{"workflow.no-agent", func(p *project) { p.lay("workflows/nightly.yaml", strings.Replace(nightly, "neo", "ghost", 1)) }, []string{"workflows", "run", "nightly"}, 2, "", "workflow.no-agent: ghost", ""},
		{"workflow.not-placed", func(p *project) { p.lay("workflows/nightly.yaml", nightly); p.running = "build" }, []string{"workflows", "run", "nightly"}, 2, "", "workflow.not-placed: dev: agent.machine-stopped: dev", ""},
		{"workflow.unsafe", func(p *project) {
			p.open = func(root string) (system.Files, error) { return nil, system.Link.Of(root) }
		}, []string{"workflows", "run", "nightly"}, 2, "", "workflow.unsafe: <project>: system.link: <project>", ""},
		{"workflow.files-failed", func(p *project) {
			p.open = func(string) (system.Files, error) { return nil, errors.New("the disk is gone") }
		}, []string{"workflows", "run", "nightly"}, 1, "", "workflow.files-failed: <project>: the disk is gone", ""},
	} {
		p := newProject(t)
		each.lay(p)
		exit, answered, refused := p.told(each.args...)
		if exit != each.exit || answered != each.answered || refused != each.refused || strings.Join(p.placed, ",") != each.placed {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q\n placed %q, want %q", each.outcome, exit, each.exit, answered, each.answered, refused, each.refused, p.placed, each.placed)
		}
	}
}

// invariant: every declared outcome of `workflows list`, once, over the folder of a project and the real door: each
// workflow by its name, with its agent, its machine and its trigger; a file no run reaches is a row that says why; a
// file of another suffix, or hidden, is no row; a project with no workflows lists none.
func TestEveryDeclaredOutcomeOfTheList(t *testing.T) {
	for _, each := range []struct {
		outcome           string
		lay               func(*project)
		exit              failure.Exit
		answered, refused string
	}{
		{"no workflows folder", func(*project) {}, 0, `{"workflows":[],"project":"site"}` + "\n", ""},
		{"each workflow, in the order of the names", func(p *project) {
			p.lay("workflows/nightly.yaml", nightly)
			p.lay("workflows/inbox.yaml", "kind: workflow\nagent: neo\nmachine: dev\non: {watch: inbox/new}\n")
			p.lay("workflows/notes.md", "not a workflow")
			p.lay("workflows/.hidden.yaml", nightly)
		}, 0, `{"workflows":[` +
			`{"name":"inbox","agent":"neo","machine":"dev","trigger":"watch inbox/new"},` +
			`{"name":"nightly","agent":"neo","machine":"dev","trigger":"clock 0 6 * * *"}],"project":"site"}` + "\n", ""},
		{"a file no run reaches says why", func(p *project) {
			p.lay("workflows/other.yaml", "kind: sandbox\n")
			p.lay("workflows/Bad.yaml", nightly)
			p.lay("workflows/twice.yaml", "kind: workflow\nagent: neo\nmachine: dev\non: {clock: '@daily', watch: inbox}\n")
		}, 0, `{"workflows":[` +
			`{"name":"Bad","unreached":"a name no workflow takes, which no command reaches"},` +
			`{"name":"other","unreached":"a file that is no workflow's"},` +
			`{"name":"twice","agent":"neo","machine":"dev","unreached":"no one trigger: a clock or a folder of the project it watches"}],"project":"site"}` + "\n", ""},
		{"workflow.unsafe", func(p *project) {
			p.open = func(root string) (system.Files, error) { return nil, system.Link.Of(root) }
		}, 2, "", "workflow.unsafe: <project>: system.link: <project>"},
		{"workflow.files-failed", func(p *project) {
			p.open = func(string) (system.Files, error) { return nil, errors.New("the disk is gone") }
		}, 1, "", "workflow.files-failed: <project>: the disk is gone"},
	} {
		p := newProject(t)
		each.lay(p)
		exit, answered, refused := p.told("workflows", "list")
		if exit != each.exit || answered != each.answered || refused != each.refused || len(p.placed) != 0 {
			t.Errorf("%s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q\n placed %q", each.outcome, exit, each.exit, answered, each.answered, refused, each.refused, p.placed)
		}
	}
}

// invariant: a run asked with `--plan` says the placing it would make and places nothing.
func TestAPlannedRunPlacesNothing(t *testing.T) {
	p := newProject(t)
	p.lay("workflows/nightly.yaml", nightly)
	exit, answered, refused := p.told("workflows", "run", "nightly", "--plan")
	if want := `{"steps":["place the agent neo on the machine dev"],"writes":[]}` + "\n"; exit != 0 || answered != want || len(p.placed) != 0 {
		t.Errorf("exit %d, answered %q, refused %q, placed %q; want %q and nothing placed", exit, answered, refused, p.placed, want)
	}
}
