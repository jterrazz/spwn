package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	agents "spwn.sh/core/agent/agent/contract"
	"spwn.sh/core/agent/team"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

// value: a project made for one run, whose root is the temporary folder resolved, as the door names it: on darwin
// that folder lies under a link, `/var` to `/private/var`.
type project struct {
	t    *testing.T
	root string
}

func newProject(t *testing.T) project {
	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	return project{t: t, root: root}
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

func (p project) link(target, name string) {
	p.t.Helper()
	if err := os.MkdirAll(filepath.Dir(p.at(name)), 0o755); err != nil {
		p.t.Fatal(err)
	}
	if err := os.Symlink(target, p.at(name)); err != nil {
		p.t.Fatal(err)
	}
}

// value: a project of two teams' files.
func (p project) ground() {
	p.lay("teams/core.yaml", "kind: team\ntitle: Core\nsummary: the core of it\ncolor: blue\n")
	p.lay("teams/ops.yaml", "kind: team\ntitle: Ops\n")
}

// value: the calls of the teams, beside a stand-in of `agents.list` that answers three agents, two of them in core.
func (p project) calls() []call.Handler { return p.callsOf(yours) }

func (p project) callsOf(whose team.Whose) []call.Handler {
	peers := &call.Router{}
	peers.List(call.Bind(agents.List, func(context.Context, agents.ListInput) (agents.Agents, error) {
		return agents.Agents{Agents: []agents.Agent{{Name: "neo", Team: "core"}, {Name: "rex"}, {Name: "ada", Team: "core"}}}, nil
	}))
	return team.Compose(peers, p.root, contracttest.Door, whose)
}

// value: a folder that is no project, so its teams are the owner's own Library's.
func yours(context.Context) (string, error) { return "", nil }

func (p project) told(args ...string) (failure.Exit, string, string) { return p.toldOf(yours, args...) }

func (p project) toldOf(whose team.Whose, args ...string) (failure.Exit, string, string) {
	exit, answered, refused := command.Program{Name: "spwn", Calls: p.callsOf(whose)}.Told(context.Background(), args)
	return exit, strings.ReplaceAll(answered, p.root, "<project>"), strings.ReplaceAll(refused, p.root, "<project>")
}

// invariant: inside a project the teams list says which project's agents belong to them; outside one they are the
// owner's own Library's, and it names no project; a project that cannot be told fails the list, never guessed.
func TestTheTeamsOfAProjectAreItsAndOutsideOneTheOwnersLibrarys(t *testing.T) {
	core := `{"name":"core","title":"Core","description":"the core of it","colour":"blue","agents":["ada","neo"]},{"name":"ops","title":"Ops","agents":[]}`
	for _, each := range []struct {
		whose             team.Whose
		exit              failure.Exit
		answered, refused string
	}{
		{func(context.Context) (string, error) { return "site", nil }, 0, `{"teams":[` + core + `],"project":"site"}` + "\n", ""},
		{yours, 0, `{"teams":[` + core + `]}` + "\n", ""},
		{func(context.Context) (string, error) { return "", failure.Mode{Code: "test.bad-file"}.Of("spwn.yaml") }, 1, "", "team.files-failed: <project>: test.bad-file: spwn.yaml"},
	} {
		p := newProject(t)
		p.ground()
		if exit, answered, refused := p.toldOf(each.whose, "teams", "list"); exit != each.exit || answered != each.answered || refused != each.refused {
			t.Errorf("exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", exit, each.exit, answered, each.answered, refused, each.refused)
		}
	}
}

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration, on a project of its own through the real door. The streams are exact.
func TestEveryDeclaredOutcomeOfTheTeamsAsFiles(t *testing.T) {
	outside := t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, "theirs.yaml"), []byte("name: Theirs\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	outcomes := []struct {
		call, outcome string
		ground        func(p project)
		args          []string
		exit          failure.Exit
		answered      string
		refused       string
	}{
		{"teams.list", "done", func(p project) {
			p.ground()
			p.lay("teams/notes.txt", "ignore")
			p.lay("teams/Bad.yaml", "kind: team\n")
			p.lay("teams/pack.yaml", "kind: pack\ntitle: Pack\n")
			p.link(filepath.Join(outside, "theirs.yaml"), "teams/away.yaml")
		}, []string{"teams", "list"}, 0,
			`{"teams":[{"name":"Bad","agents":[],"unreached":"a name no team takes, which no command reaches"},{"name":"away","agents":[],"unreached":"a link, which is never followed"},{"name":"core","title":"Core","description":"the core of it","colour":"blue","agents":["ada","neo"]},{"name":"ops","title":"Ops","agents":[]},{"name":"pack","agents":[],"unreached":"a file that is no team's"}]}` + "\n", ""},
		{"teams.list", "none", func(project) {}, []string{"teams", "list"}, 0, `{"teams":[]}` + "\n", ""},
		{"teams.list", "team.unsafe", func(p project) { p.link(outside, "teams") }, []string{"teams", "list"}, 2, "", "team.unsafe: teams: system.link: teams"},
		{"teams.list", "team.files-failed", func(p project) { _ = os.RemoveAll(p.root) }, []string{"teams", "list"}, 1, "",
			"team.files-failed: <project>: system.no-folder: <project>: lstat <project>: no such file or directory"},
		{"teams.show", "done", func(p project) { p.ground() }, []string{"teams", "show", "core"}, 0,
			`{"name":"core","title":"Core","description":"the core of it","colour":"blue","agents":["ada","neo"]}` + "\n", ""},
		{"teams.show", "team.bad-name", func(project) {}, []string{"teams", "show", "../core"}, 2, "", "team.bad-name: ../core"},
		{"teams.show", "team.not-found", func(p project) { p.ground() }, []string{"teams", "show", "ghost"}, 2, "", "team.not-found: ghost"},
		{"teams.show", "team.not-found of another kind", func(p project) { p.lay("teams/pack.yaml", "kind: pack\n") }, []string{"teams", "show", "pack"}, 2, "", "team.not-found: pack"},
		{"teams.show", "team.unsafe", func(p project) { p.link(filepath.Join(outside, "theirs.yaml"), "teams/core.yaml") },
			[]string{"teams", "show", "core"}, 2, "", "team.unsafe: core: system.link: teams/core.yaml"},
		{"teams.show", "team.files-failed", func(p project) { p.lay("teams/core.yaml", "- a list\n") },
			[]string{"teams", "show", "core"}, 1, "", "team.files-failed: core: yaml: unmarshal errors:\n  line 1: cannot unmarshal !!seq into domain.Said"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		p := newProject(t)
		o.ground(p)
		exit, answered, refused := p.told(o.args...)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, handler := range newProject(t).calls() {
		meta := handler.Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its answer", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}

// invariant: a name that is not one name reaches no file, refused by its letters before any file is opened.
func TestANameThatIsNotOneNameReachesNoTeam(t *testing.T) {
	for _, name := range []string{"../core", "/etc/passwd", "a/b", ".", "..", "Core", "cоre", "core.yaml", "-core", "list", ""} {
		p := newProject(t)
		p.ground()
		if exit, _, refused := p.told("teams", "show", name); exit != 2 || !strings.HasPrefix(refused, "team.bad-name") {
			t.Errorf("show %q: %d %s", name, exit, refused)
		}
	}
}
