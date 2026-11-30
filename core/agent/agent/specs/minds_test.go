package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/agent/agent"
	"spwn.sh/core/agent/agent/contract"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

// value: a project made for one run, its agents laid by the system's own calls, and the calls of the brick on it,
// through the real door. Its root is the temporary folder resolved, as the door names it: on darwin that folder
// lies under a link, `/var` to `/private/var`.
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

func (p project) folder(name string) {
	p.t.Helper()
	if err := os.MkdirAll(p.at(name), 0o755); err != nil {
		p.t.Fatal(err)
	}
}

func (p project) link(target, name string) {
	p.t.Helper()
	if err := os.Symlink(target, p.at(name)); err != nil {
		p.t.Fatal(err)
	}
}

// value: an agent as `agents create` lays one: its file, and the folder beside it.
func (p project) agent(name string) {
	p.lay("agents/"+name+".yaml", "kind: agent\nsummary: "+name+" reviews\nharness: claude-code\n")
	p.lay("agents/"+name+"/SOUL.md", "# "+name+"\n")
	p.lay("agents/"+name+"/playbooks/deploy.md", "when: deploying\n")
	p.lay("agents/"+name+"/journal/day.md", "a day\n")
}

func (p project) calls() []call.Handler {
	return agent.Compose(&call.Router{}, p.root, contracttest.Door, shelf, yours)
}

// value: a folder that is no project, so its agents are the owner's own Library's, and that holds no project of any
// name.
func yours(context.Context, string) (string, string, bool, error) { return "", "", false, nil }

// value: a folder that is the project `site`, with the project `lab` in its folder `lab`, as the project brick says.
func sites(_ context.Context, project string) (string, string, bool, error) {
	switch project {
	case "", "site":
		return "site", ".", true, nil
	case "lab":
		return "lab", "lab", true, nil
	}
	return "", "", false, nil
}

// invariant: inside a project the agents are the project's, and the list says which; outside one they are the
// owner's own Library's, and it names no project; a project that cannot be told fails the list, never guessed.
func TestTheAgentsOfAProjectAreItsAndOutsideOneTheOwnersLibrarys(t *testing.T) {
	for _, each := range []struct {
		whose             agent.Whose
		exit              failure.Exit
		answered, refused string
	}{
		{sites, 0, `{"agents":[{"name":"neo","description":"neo reviews","harness":"claude-code"}],"project":"site"}` + "\n", ""},
		{yours, 0, `{"agents":[{"name":"neo","description":"neo reviews","harness":"claude-code"}]}` + "\n", ""},
		{func(context.Context, string) (string, string, bool, error) {
			return "", "", false, failure.Mode{Code: "test.bad-file"}.Of("spwn.yaml")
		}, 1, "", "agent.files-failed: <project>: test.bad-file: spwn.yaml"},
	} {
		p := newProject(t)
		p.agent("neo")
		program := command.Program{Name: "spwn", Calls: agent.Compose(&call.Router{}, p.root, contracttest.Door, shelf, each.whose)}
		exit, answered, refused := program.Told(context.Background(), []string{"agents", "list"})
		answered, refused = strings.ReplaceAll(answered, p.root, "<project>"), strings.ReplaceAll(refused, p.root, "<project>")
		if exit != each.exit || answered != each.answered || refused != each.refused {
			t.Errorf("exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", exit, each.exit, answered, each.answered, refused, each.refused)
		}
	}
}

// invariant: a project's agents come from their files in its folder, which the agents ask the project brick for by
// the project's name: the agents of `lab` are the files of `lab/agents`, none of this folder's, and a name no project
// has is refused.
func TestAProjectsAgentsAreReadInTheFolderItsNameSays(t *testing.T) {
	p := newProject(t)
	p.agent("neo")
	p.lay("lab/spwn.yaml", "name: lab\n")
	p.lay("lab/agents/ada.yaml", "kind: agent\nsummary: ada tries\nharness: codex\n")
	p.lay("lab/agents/ada/SOUL.md", "# ada\n")
	program := command.Program{Name: "spwn", Calls: agent.Compose(&call.Router{}, p.root, contracttest.Door, shelf, sites)}
	for _, each := range []struct {
		args              []string
		exit              failure.Exit
		answered, refused string
	}{
		{[]string{"agents", "list", "--project", "lab"}, 0, `{"agents":[{"name":"ada","description":"ada tries","harness":"codex"}],"project":"lab"}` + "\n", ""},
		{[]string{"agents", "list", "--project", "site"}, 0, `{"agents":[{"name":"neo","description":"neo reviews","harness":"claude-code"}],"project":"site"}` + "\n", ""},
		{[]string{"agents", "list", "--project", "ghost"}, 2, "", "agent.unknown-project: ghost"},
	} {
		exit, answered, refused := program.Told(context.Background(), each.args)
		if exit != each.exit || answered != each.answered || refused != each.refused {
			t.Errorf("%v: exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", each.args, exit, each.exit, answered, each.answered, refused, each.refused)
		}
	}
}

// value: the Library as the brick is handed it, the fake of its one read of an entry: `@spwn/scout` an agent with
// its folder, `@spwn/agent-ready` an entry of another kind, and no other name.
func shelf(_ context.Context, name string) (map[string][]byte, bool, error) {
	switch name {
	case "@spwn/scout":
		return map[string][]byte{
			"agents/scout.yaml":              []byte("kind: agent\nsummary: scout looks around\nharness: codex\n"),
			"agents/scout/SOUL.md":           []byte("# scout\n"),
			"agents/scout/playbooks/look.md": []byte("when: looking\n"),
			"agents/scout/journal/day.md":    []byte("a day\n"),
		}, true, nil
	case "@spwn/agent-ready":
		return map[string][]byte{"packs/agent-ready.yaml": []byte("kind: pack\n")}, true, nil
	}
	return nil, false, nil
}

// value: what a name holds, as the test reads it from outside the door: nothing when absent.
func (p project) holds(name string) string {
	data, err := os.ReadFile(p.at(name))
	if err != nil {
		return "<absent>"
	}
	return string(data)
}

// value: every name below the project, sorted, a link said as one.
func (p project) tree() []string {
	var names []string
	_ = filepath.Walk(p.root, func(at string, info os.FileInfo, err error) error {
		if err == nil && at != p.root {
			relative, _ := filepath.Rel(p.root, at)
			if info.Mode()&os.ModeSymlink != 0 {
				relative += "@"
			}
			names = append(names, filepath.ToSlash(relative))
		}
		return nil
	})
	slices.Sort(names)
	return names
}

func (p project) told(args ...string) (failure.Exit, string, string) {
	exit, answered, refused := command.Program{Name: "spwn", Calls: p.calls()}.Told(context.Background(), args)
	return exit, strings.ReplaceAll(answered, p.root, "<project>"), strings.ReplaceAll(refused, p.root, "<project>")
}

// invariant: every declared outcome of every file call of the brick, once, through the command derived from its
// declaration, on a project of its own through the real door. The streams are exact.
func TestEveryDeclaredOutcomeOfTheAgentsAsFiles(t *testing.T) {
	outside := t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, "theirs"), []byte("theirs"), 0o644); err != nil {
		t.Fatal(err)
	}
	neo := `{"name":"neo","description":"neo reviews","harness":"claude-code","folder":"<project>/agents/neo","layers":[{"name":"journal","files":["day.md"]},{"name":"playbooks","files":["deploy.md"]}]}` + "\n"
	blank := `{"name":"ada","description":"A blank agent; replace this line with what ada is for.","harness":"claude-code","folder":"<project>/agents/ada","layers":[{"name":"journal","files":[]},{"name":"playbooks","files":[]}]}` + "\n"
	outcomes := []struct {
		call, outcome string
		ground        func(p project)
		args          func(p project) []string
		exit          failure.Exit
		answered      string
		refused       string
	}{
		{"agents.list", "done", func(p project) {
			p.agent("neo")
			p.lay("agents/Bad.Name.yaml", "kind: agent\n")
			p.folder("agents/loose")
			p.link(filepath.Join(outside, "theirs"), "agents/away.yaml")
		},
			func(project) []string { return []string{"agents", "list"} }, 0,
			`{"agents":[{"name":"Bad.Name","unreached":"a name no agent takes, which no command reaches"},{"name":"away","unreached":"a link, which is never followed"},{"name":"neo","description":"neo reviews","harness":"claude-code"}]}` + "\n", ""},
		{"agents.list", "none", func(project) {}, func(project) []string { return []string{"agents", "list"} }, 0, `{"agents":[]}` + "\n", ""},
		{"agents.list", "agent.unknown-project", func(p project) { p.agent("neo") },
			func(project) []string { return []string{"agents", "list", "--project", "ghost"} }, 2, "", "agent.unknown-project: ghost"},
		{"agents.list", "agent.unsafe", func(p project) { p.link(outside, "agents") },
			func(project) []string { return []string{"agents", "list"} }, 2, "", "agent.unsafe: agents: system.link: agents"},
		{"agents.list", "agent.files-failed", func(p project) { _ = os.RemoveAll(p.root) },
			func(project) []string { return []string{"agents", "list"} }, 1, "", "agent.files-failed: <project>: system.no-folder: <project>: lstat <project>: no such file or directory"},
		{"agents.show", "done", func(p project) { p.agent("neo") }, func(project) []string { return []string{"agents", "show", "neo"} }, 0, neo, ""},
		{"agents.show", "agent.bad-name", func(p project) { p.agent("neo") }, func(project) []string { return []string{"agents", "show", "../neo"} }, 2, "", "agent.bad-name: ../neo"},
		{"agents.show", "agent.not-found", func(p project) { p.agent("neo") }, func(project) []string { return []string{"agents", "show", "ghost"} }, 2, "", "agent.not-found: ghost"},
		{"agents.show", "agent.unsafe", func(p project) { p.agent("neo"); p.link(outside, "agents/neo/playbooks/away") },
			func(project) []string { return []string{"agents", "show", "neo"} }, 2, "", "agent.unsafe: neo/playbooks/away"},
		{"agents.show", "agent.files-failed", func(p project) { p.lay("agents/neo.yaml", "summary: [unclosed\n") },
			func(project) []string { return []string{"agents", "show", "neo"} }, 1, "", "agent.files-failed: neo: yaml: line 1: did not find expected ',' or ']'"},
		{"agents.create", "done", func(project) {}, func(project) []string { return []string{"agents", "create", "ada"} }, 0, blank, ""},
		{"agents.create", "from", func(p project) {
			p.lay("store/agents/scout.yaml", "kind: agent\nsummary: a store of the project is no Library\n")
		}, func(project) []string {
			return []string{"agents", "create", "ada", "--from", "@spwn/scout", "--team", "core"}
		}, 0,
			`{"name":"ada","description":"scout looks around","team":"core","harness":"codex","folder":"<project>/agents/ada","layers":[{"name":"playbooks","files":["look.md"]}]}` + "\n", ""},
		{"agents.create", "agent.not-offered", func(p project) { p.lay("store/agents/ghost.yaml", "kind: agent\n") },
			func(project) []string { return []string{"agents", "create", "ada", "--from", "@spwn/ghost"} }, 2, "", "agent.not-offered: @spwn/ghost"},
		{"agents.create", "agent.not-offered by an entry of another kind", func(project) {},
			func(project) []string { return []string{"agents", "create", "ada", "--from", "@spwn/agent-ready"} }, 2, "", "agent.not-offered: @spwn/agent-ready"},
		{"agents.create", "agent.bad-name of the Library", func(project) {},
			func(project) []string { return []string{"agents", "create", "ada", "--from", "@spwn/../scout"} }, 2, "", "agent.bad-name: @spwn/../scout"},
		{"agents.create", "agent.bad-name", func(project) {}, func(project) []string { return []string{"agents", "create", "Ada"} }, 2, "", "agent.bad-name: Ada"},
		{"agents.create", "agent.exists", func(p project) { p.lay("agents/ada/notes", "mine") },
			func(project) []string { return []string{"agents", "create", "ada"} }, 2, "", "agent.exists: ada"},
		{"agents.create", "agent.unknown-harness", func(project) {}, func(project) []string { return []string{"agents", "create", "ada", "--harness", "gpt"} }, 2, "", "agent.unknown-harness: gpt"},
		{"agents.create", "agent.unsafe", func(p project) { p.link(outside, "agents") },
			func(project) []string { return []string{"agents", "create", "ada"} }, 2, "", "agent.unsafe: agents: system.link: agents"},
		{"agents.create", "agent.files-failed", func(p project) { _ = os.RemoveAll(p.root) },
			func(project) []string { return []string{"agents", "create", "ada"} }, 1, "", "agent.files-failed: <project>: system.no-folder: <project>: lstat <project>: no such file or directory"},
		{"agents.edit", "done", func(p project) { p.agent("neo") }, func(project) []string {
			return []string{"agents", "edit", "neo", "--harness", "codex", "--team", "core"}
		}, 0,
			`{"name":"neo","description":"neo reviews","team":"core","harness":"codex"}` + "\n", ""},
		{"agents.edit", "cleared", func(p project) {
			p.lay("agents/neo.yaml", "kind: agent\nsummary: neo reviews\nteam: core\nharness: codex\n")
		},
			func(project) []string { return []string{"agents", "edit", "neo", "--team", "", "--harness="} }, 0,
			`{"name":"neo","description":"neo reviews"}` + "\n", ""},
		{"agents.edit", "agent.bad-name", func(project) {}, func(project) []string { return []string{"agents", "edit", "a/b", "--team", "core"} }, 2, "", "agent.bad-name: a/b"},
		{"agents.edit", "agent.not-found", func(project) {}, func(project) []string { return []string{"agents", "edit", "neo", "--team", "core"} }, 2, "", "agent.not-found: neo"},
		{"agents.edit", "agent.nothing-asked", func(p project) { p.agent("neo") }, func(project) []string { return []string{"agents", "edit", "neo"} }, 2, "", "agent.nothing-asked"},
		{"agents.edit", "agent.unknown-harness", func(p project) { p.agent("neo") }, func(project) []string { return []string{"agents", "edit", "neo", "--harness", "gpt"} }, 2, "", "agent.unknown-harness: gpt"},
		{"agents.edit", "agent.unsafe", func(p project) {
			p.folder("agents")
			p.link(filepath.Join(outside, "theirs"), "agents/neo.yaml")
		},
			func(project) []string { return []string{"agents", "edit", "neo", "--team", "core"} }, 2, "", "agent.unsafe: neo: system.link: agents/neo.yaml"},
		{"agents.edit", "agent.files-failed", func(p project) { p.lay("agents/neo.yaml", "- a list\n") },
			func(project) []string { return []string{"agents", "edit", "neo", "--team", "core"} }, 1, "", "agent.files-failed: neo: yaml: unmarshal errors:\n  line 1: cannot unmarshal !!seq into domain.Said"},
		{"agents.delete", "done", func(p project) { p.agent("neo") }, func(project) []string { return []string{"agents", "delete", "neo", "--confirm", "neo"} }, 0, `{"name":"neo"}` + "\n", ""},
		{"agents.delete", "agent.bad-name", func(project) {}, func(project) []string { return []string{"agents", "delete", "..", "--confirm", ".."} }, 2, "", "agent.bad-name: .."},
		{"agents.delete", "agent.not-found", func(p project) { p.folder("agents/neo") }, func(project) []string { return []string{"agents", "delete", "neo", "--confirm", "neo"} }, 2, "", "agent.not-found: neo"},
		{"agents.delete", "agent.unsafe", func(p project) { p.agent("neo"); os.Chmod(p.at("agents"), 0o777) },
			func(project) []string { return []string{"agents", "delete", "neo", "--confirm", "neo"} }, 2, "", "agent.unsafe: neo: system.open-folder: agents/neo"},
		{"agents.delete", "agent.files-failed", func(p project) { p.lay("agents/neo.yaml", "summary: [unclosed\n") },
			func(project) []string { return []string{"agents", "delete", "neo", "--confirm", "neo"} }, 1, "", "agent.files-failed: neo: yaml: line 1: did not find expected ',' or ']'"},
		{"agents.fork", "done", func(p project) { p.agent("neo") }, func(project) []string { return []string{"agents", "fork", "neo", "--as", "neo-2"} }, 0,
			`{"from":"neo","to":"neo-2","layers":["playbooks"]}` + "\n", ""},
		{"agents.fork", "agent.bad-name", func(p project) { p.agent("neo") }, func(project) []string { return []string{"agents", "fork", "neo", "--as", "neo/2"} }, 2, "", "agent.bad-name: neo/2"},
		{"agents.fork", "agent.not-found", func(project) {}, func(project) []string { return []string{"agents", "fork", "neo", "--as", "neo-2"} }, 2, "", "agent.not-found: neo"},
		{"agents.fork", "agent.exists", func(p project) { p.agent("neo"); p.agent("neo-2") }, func(project) []string { return []string{"agents", "fork", "neo", "--as", "neo-2"} }, 2, "", "agent.exists: neo-2"},
		{"agents.fork", "agent.unsafe", func(p project) { p.agent("neo"); p.link(outside, "agents/neo/knowledge") },
			func(project) []string { return []string{"agents", "fork", "neo", "--as", "neo-2"} }, 2, "", "agent.unsafe: neo/knowledge"},
		{"agents.fork", "agent.files-failed", func(p project) { p.lay("agents/neo.yaml", "summary: [unclosed\n") },
			func(project) []string { return []string{"agents", "fork", "neo", "--as", "neo-2"} }, 1, "", "agent.files-failed: neo: yaml: line 1: did not find expected ',' or ']'"},
		{"agents.export", "done", func(p project) { p.agent("neo") }, func(project) []string { return []string{"agents", "export", "neo"} }, 0,
			`{"agent":"neo","archive":"<project>/neo.tar.gz"}` + "\n", ""},
		{"agents.export", "agent.bad-name", func(project) {}, func(project) []string { return []string{"agents", "export", "/etc"} }, 2, "", "agent.bad-name: /etc"},
		{"agents.export", "agent.not-found", func(project) {}, func(project) []string { return []string{"agents", "export", "neo"} }, 2, "", "agent.not-found: neo"},
		{"agents.export", "agent.archive-exists", func(p project) { p.agent("neo"); p.lay("neo.tar.gz", "mine") },
			func(project) []string { return []string{"agents", "export", "neo"} }, 2, "", "agent.archive-exists: <project>/neo.tar.gz"},
		{"agents.export", "agent.unsafe", func(p project) { p.agent("neo"); p.link(filepath.Join(outside, "theirs"), "neo.tar.gz") },
			func(project) []string { return []string{"agents", "export", "neo"} }, 2, "", "agent.unsafe: <project>/neo.tar.gz: system.link: neo.tar.gz"},
		{"agents.export", "agent.files-failed", func(p project) { p.agent("neo") },
			func(p project) []string { return []string{"agents", "export", "neo", "--to", p.at("absent")} }, 1, "", "agent.files-failed: <project>/absent: system.no-folder: <project>/absent: lstat <project>/absent: no such file or directory"},
		{"agents.import", "done", func(p project) { p.lay("neo.tar.gz", string(archive(agentEntries("neo")...))) },
			func(project) []string { return []string{"agents", "import", "neo.tar.gz"} }, 0,
			`{"name":"neo","description":"neo reviews","harness":"claude-code","folder":"<project>/agents/neo","layers":[{"name":"playbooks","files":["deploy.md"]}]}` + "\n", ""},
		{"agents.import", "agent.bad-name", func(p project) { p.lay("neo.tar.gz", string(archive(agentEntries("neo")...))) },
			func(project) []string { return []string{"agents", "import", "neo.tar.gz", "--as", "../neo"} }, 2, "", "agent.bad-name: ../neo"},
		{"agents.import", "agent.exists", func(p project) { p.agent("neo"); p.lay("neo.tar.gz", string(archive(agentEntries("neo")...))) },
			func(project) []string { return []string{"agents", "import", "neo.tar.gz"} }, 2, "", "agent.exists: neo"},
		{"agents.import", "agent.bad-archive", func(p project) {
			p.lay("neo.tar.gz", string(archive(contracttest.Entry{Name: "SOUL.md", Body: "# neo\n"})))
		},
			func(project) []string { return []string{"agents", "import", "neo.tar.gz"} }, 2, "", "agent.bad-archive: <project>/neo.tar.gz: agent.not-found: neo"},
		{"agents.import", "agent.unsafe", func(p project) { p.link(filepath.Join(outside, "theirs"), "neo.tar.gz") },
			func(project) []string { return []string{"agents", "import", "neo.tar.gz"} }, 2, "", "agent.unsafe: <project>/neo.tar.gz: system.link: neo.tar.gz"},
		{"agents.import", "agent.files-failed", func(project) {},
			func(p project) []string { return []string{"agents", "import", p.at("absent/neo.tar.gz")} }, 1, "", "agent.files-failed: <project>/absent/neo.tar.gz: system.no-folder: <project>/absent: lstat <project>/absent: no such file or directory"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		p := newProject(t)
		o.ground(p)
		exit, answered, refused := p.told(o.args(p)...)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, handler := range newProject(t).calls()[1:] {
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

// value: the entries of an archive export writes of an agent: its two files, a playbook and a folder, no journal.
func agentEntries(name string) []contracttest.Entry {
	return []contracttest.Entry{
		{Name: "playbooks/"},
		{Name: "agent.yaml", Body: "kind: agent\nsummary: " + name + " reviews\nharness: claude-code\n"},
		{Name: "SOUL.md", Body: "# " + name + "\n"},
		{Name: "playbooks/deploy.md", Body: "when: deploying\n"},
	}
}

func archive(entries ...contracttest.Entry) []byte { return contracttest.TarGz(entries...) }

// invariant: what the project brick is handed of a project's agents is what `agents list` reads, each with its prompt:
// a prompt with no file beside it is no agent, a hidden file is none, and an agent with no prompt is handed as one. A
// new project's starter agent is this brick's own creation, in the project's folder, and the paths it says it writes
// are the ones it writes.
func TestAProjectIsHandedTheAgentsThatAgentsListReads(t *testing.T) {
	p := newProject(t)
	p.agent("neo")
	p.lay("agents/rev.yaml", "kind: agent\nsummary: rev reviews\n")
	p.lay("agents/ghost/SOUL.md", "# ghost\n")
	p.lay("agents/.hidden.yaml", "kind: agent\n")
	door, err := contracttest.Door(p.root)
	if err != nil {
		t.Fatal(err)
	}
	projects := agent.Kept(door)
	kept, err := projects.Agents(context.Background(), ".")
	want := contract.Kept{Folder: "agents", Prompts: []contract.Prompt{
		{Name: "neo", File: "agents/neo.yaml", Path: "agents/neo/SOUL.md", Bytes: []byte("# neo\n"), Holds: true},
		{Name: "rev", File: "agents/rev.yaml", Path: "agents/rev/SOUL.md"},
	}}
	if err != nil || !reflect.DeepEqual(kept, want) {
		t.Errorf("handed %+v, %v\nwant %+v", kept, err, want)
	}
	if err := projects.Start(context.Background(), "web", "neo", "codex"); err != nil {
		t.Fatal(err)
	}
	writes := projects.Starting("web", "neo")
	if !slices.Equal(writes, []string{"web/agents/neo.yaml", "web/agents/neo/SOUL.md"}) {
		t.Errorf("the starter writes %v", writes)
	}
	for _, written := range writes {
		if _, err := os.Stat(p.at(written)); err != nil {
			t.Errorf("%s was said and not written: %v", written, err)
		}
	}
	if said, err := os.ReadFile(p.at("web/agents/neo.yaml")); err != nil || !strings.Contains(string(said), "harness: codex\n") {
		t.Errorf("the starter's file: %q, %v", said, err)
	}
	if web, err := projects.Agents(context.Background(), "web"); err != nil || len(web.Prompts) != 1 || !web.Prompts[0].Holds {
		t.Errorf("the new project's agents: %+v, %v", web, err)
	}
}
