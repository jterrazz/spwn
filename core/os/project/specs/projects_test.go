package specs_test

import (
	"bytes"
	"context"
	"path"
	"strings"
	"testing"

	system "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/os/project"
	"spwn.sh/core/os/project/contract"
)

// value: the project the proofs stand on: `site` at the root, two agents each declared by its own file, and `lab` in
// a folder under it, with no agent.
var site = map[string]string{
	"spwn.yaml":          "name: site\n",
	"agents/neo.yaml":    "kind: agent\nsummary: neo writes\n",
	"agents/neo/SOUL.md": "# neo\n",
	"agents/rev.yaml":    "kind: agent\nsummary: rev reviews\n",
	"agents/rev/SOUL.md": "# rev\n",
	"lab/spwn.yaml":      "name: lab\n",
	"notes.txt":          "not a project\n",
}

func ground(files map[string]string) *systemfake.Files {
	laid := systemfake.NewFiles()
	for name, content := range files {
		laid.Lay(name, []byte(content), 0o644)
	}
	return laid
}

func with(files map[string]string, name, content string) map[string]string {
	changed := map[string]string{}
	for key, value := range files {
		changed[key] = value
	}
	if content == "" {
		delete(changed, name)
		return changed
	}
	changed[name] = content
	return changed
}

// value: the door of a project whose writes below one name are refused, as a folder that is not the owner's is.
type refusing struct {
	*systemfake.Files
	below string
}

func (r refusing) Write(ctx context.Context, name string, data []byte, mode system.Permissions, seen system.Seen) error {
	if strings.HasPrefix(name, r.below) {
		return system.NotOwner.Of(name)
	}
	return r.Files.Write(ctx, name, data, mode, seen)
}

var large = strings.Repeat("x", 1<<20+1)

const (
	planned = `{"project":"site","valid":true,"issues":[],"adds":[{"agent":"neo","path":".spwn/agents/neo/CLAUDE.md","byHand":false},{"agent":"rev","path":".spwn/agents/rev/CLAUDE.md","byHand":false}],"overwrites":[],"removes":[]}` + "\n"
	applied = `{"project":"site","adds":[{"agent":"neo","path":".spwn/agents/neo/CLAUDE.md","byHand":false},{"agent":"rev","path":".spwn/agents/rev/CLAUDE.md","byHand":false}],"overwrites":[],"removes":[]}` + "\n"
	blocked = `{"project":"site","valid":false,"issues":[{"path":"agents/rev/SOUL.md","says":"the agent rev has no prompt","repair":"write who the agent is in agents/rev/SOUL.md","blocks":true}],"adds":[],"overwrites":[],"removes":[]}` + "\n"
)

// invariant: every declared outcome of the six calls, once, through the command derived from their declaration, over
// the files of a project held behind the door. What it answers is exact, but for the words of the YAML reader.
func TestEveryDeclaredOutcomeOfProjects(t *testing.T) {
	broken := with(site, "spwn.yaml", "name: [\n")
	tooLarge := with(site, "agents/neo/SOUL.md", large)
	outcomes := []struct {
		call     string
		outcome  string
		files    system.Files
		args     []string
		exit     failure.Exit
		answered string
		refused  string
	}{
		{"projects.list", "done", ground(site), []string{"projects", "list"}, 0,
			`{"projects":[{"name":"site","folder":".","agents":2,"applied":false},{"name":"lab","folder":"lab","agents":0,"applied":true}]}` + "\n", ""},
		{"projects.list", "project.bad-file", ground(broken), []string{"projects", "list"}, 2, "", "project.bad-file: spwn.yaml: "},
		{"projects.list", "project.unreadable", ground(tooLarge), []string{"projects", "list"}, 2, "",
			"project.unreadable: agents/neo/SOUL.md: system.too-large: agents/neo/SOUL.md"},

		{"projects.show", "done", ground(site), []string{"projects", "show"}, 0,
			`{"name":"site","folder":".","file":"spwn.yaml","harness":"claude-code"}` + "\n", ""},
		{"projects.show", "done, by its name", ground(site), []string{"projects", "show", "lab"}, 0,
			`{"name":"lab","folder":"lab","file":"lab/spwn.yaml","harness":"claude-code"}` + "\n", ""},
		{"projects.show", "project.no-project", ground(nil), []string{"projects", "show"}, 2, "", "project.no-project: ."},
		{"projects.show", "project.unknown-project", ground(site), []string{"projects", "show", "ghost"}, 2, "", "project.unknown-project: ghost"},
		{"projects.show", "project.bad-file", ground(broken), []string{"projects", "show"}, 2, "", "project.bad-file: spwn.yaml: "},
		{"projects.show", "project.unreadable", ground(with(site, "spwn.yaml", large)), []string{"projects", "show"}, 2, "",
			"project.unreadable: spwn.yaml: system.too-large: spwn.yaml"},

		{"projects.create", "done", ground(site), []string{"projects", "create", "web"}, 0,
			`{"name":"web","folder":"web","file":"web/spwn.yaml","harness":"claude-code"}` + "\n", ""},
		{"projects.create", "done, on its plan", ground(site), []string{"projects", "create", "web", "--harness", "codex", "--plan"}, 0,
			`{"steps":["make the folder web and write the project in it"],"writes":["web/.gitignore","web/agents/neo.yaml","web/agents/neo/SOUL.md","web/spwn.yaml"]}` + "\n", ""},
		{"projects.create", "project.bad-name", ground(site), []string{"projects", "create", "Web"}, 2, "", "project.bad-name: Web"},
		{"projects.create", "project.unknown-harness", ground(site), []string{"projects", "create", "web", "--harness", "vim"}, 2, "", "project.unknown-harness: vim"},
		{"projects.create", "project.exists", ground(site), []string{"projects", "create", "lab"}, 2, "", "project.exists: lab"},
		{"projects.create", "project.unreadable", refusing{ground(site), "web/"}, []string{"projects", "create", "web"}, 2, "",
			"project.unreadable: web/.gitignore: system.not-owner: web/.gitignore"},

		{"projects.plan", "done", ground(site), []string{"projects", "plan"}, 0, planned, ""},
		{"projects.plan", "done, with a rule that blocks", ground(with(site, "agents/rev/SOUL.md", "")), []string{"projects", "plan"}, 0, blocked, ""},
		{"projects.plan", "project.no-project", ground(nil), []string{"projects", "plan"}, 2, "", "project.no-project: ."},
		{"projects.plan", "project.bad-file", ground(broken), []string{"projects", "plan"}, 2, "", "project.bad-file: spwn.yaml: "},
		{"projects.plan", "project.unreadable", ground(tooLarge), []string{"projects", "plan"}, 2, "",
			"project.unreadable: agents/neo/SOUL.md: system.too-large: agents/neo/SOUL.md"},

		{"projects.apply", "confirmation.needed", ground(site), []string{"projects", "apply"}, 2, "",
			"confirmation.needed: each file the plan overwrites or removes in the agents' run folders is lost, a file edited by hand among them"},
		{"projects.apply", "done", ground(site), []string{"projects", "apply", "--yes"}, 0, applied, ""},
		{"projects.apply", "done, on its plan", ground(site), []string{"projects", "apply", "--plan"}, 0,
			`{"steps":["add .spwn/agents/neo/CLAUDE.md","add .spwn/agents/rev/CLAUDE.md"],"writes":[".spwn/agents/neo/CLAUDE.md",".spwn/agents/rev/CLAUDE.md",".spwn/applied.json"]}` + "\n", ""},
		{"projects.apply", "project.no-project", ground(nil), []string{"projects", "apply", "--yes"}, 2, "", "project.no-project: ."},
		{"projects.apply", "project.bad-file", ground(broken), []string{"projects", "apply", "--yes"}, 2, "", "project.bad-file: spwn.yaml: "},
		{"projects.apply", "project.unreadable", ground(tooLarge), []string{"projects", "apply", "--yes"}, 2, "",
			"project.unreadable: agents/neo/SOUL.md: system.too-large: agents/neo/SOUL.md"},
		{"projects.apply", "project.invalid", ground(with(site, "agents/rev/SOUL.md", "")), []string{"projects", "apply", "--yes"}, 2, "",
			"project.invalid: agents/rev/SOUL.md: the agent rev has no prompt"},
		{"projects.apply", "project.not-written", refusing{ground(site), ".spwn/agents/rev/"}, []string{"projects", "apply", "--yes"}, 1, "",
			"project.not-written: .spwn/agents/rev/CLAUDE.md: system.not-owner: .spwn/agents/rev/CLAUDE.md"},
		{"projects.apply", "project.not-recorded", refusing{ground(site), ".spwn/applied.json"}, []string{"projects", "apply", "--yes"}, 1, "",
			"project.not-recorded: .spwn/applied.json: system.not-owner: .spwn/applied.json"},

		{"projects.diff", "done", ground(site), []string{"projects", "diff"}, 0, `{"project":"site","rows":[]}` + "\n", ""},
		{"projects.diff", "project.no-project", ground(nil), []string{"projects", "diff"}, 2, "", "project.no-project: ."},
		{"projects.diff", "project.bad-file", ground(broken), []string{"projects", "diff"}, 2, "", "project.bad-file: spwn.yaml: "},
		{"projects.diff", "project.unreadable", ground(tooLarge), []string{"projects", "diff"}, 2, "",
			"project.unreadable: agents/neo/SOUL.md: system.too-large: agents/neo/SOUL.md"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := command.Program{Name: "spwn", Calls: project.Compose(o.files)}.Told(context.Background(), o.args)
		tail := o.outcome == "project.bad-file" && strings.HasPrefix(refused, o.refused)
		if exit != o.exit || answered != o.answered || refused != o.refused && !tail {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, handler := range project.Compose(ground(nil)) {
		meta := handler.Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		if meta.Confirms && !proven[meta.Name+" confirmation.needed"] {
			t.Errorf("%s changes files, and no specification proves it asks first", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}

func told(t *testing.T, files system.Files, args ...string) string {
	t.Helper()
	exit, answered, refused := command.Program{Name: "spwn", Calls: project.Compose(files)}.Told(context.Background(), args)
	if exit != 0 {
		t.Fatalf("%v: exit %d: %s", args, exit, refused)
	}
	return answered
}

func holds(t *testing.T, files *systemfake.Files, name string) string {
	t.Helper()
	data, _, isFile, _ := files.Holds(name)
	if !isFile {
		t.Fatalf("%s holds no file", name)
	}
	return string(data)
}

// invariant: an apply after a plan writes what the plan said, each agent's prompt rendered by its project's harness,
// and a second apply finds nothing to change.
func TestAnApplyWritesWhatThePlanSaid(t *testing.T) {
	files := ground(site)
	if said := told(t, files, "projects", "plan"); said != planned {
		t.Fatalf("plan:\n %q\nwant %q", said, planned)
	}
	if said := told(t, files, "projects", "apply", "--yes"); said != applied {
		t.Fatalf("apply:\n %q\nwant %q", said, applied)
	}
	if neo, rev := holds(t, files, ".spwn/agents/neo/CLAUDE.md"), holds(t, files, ".spwn/agents/rev/CLAUDE.md"); neo != "# neo\n" || rev != "# rev\n" {
		t.Errorf("the run folders hold %q and %q, not the prompts", neo, rev)
	}
	if _, _, isFile, _ := files.Holds(".spwn/agents/rev/AGENTS.md"); isFile {
		t.Error("an agent was rendered by a harness its project does not name")
	}
	again := `{"project":"site","valid":true,"issues":[],"adds":[],"overwrites":[],"removes":[]}` + "\n"
	if said := told(t, files, "projects", "plan"); said != again {
		t.Errorf("a plan after an apply:\n %q\nwant %q", said, again)
	}
	if said := told(t, files, "projects", "list"); !strings.Contains(said, `"folder":".","agents":2,"applied":true`) {
		t.Errorf("list after an apply: %q", said)
	}
}

// invariant: a file of a run folder edited by hand is an overwrite by hand, and a file apply wrote for an agent whose
// file is gone is a removal; the diff names both, and changes nothing.
func TestAFileEditedByHandIsSaidBeforeItIsLost(t *testing.T) {
	files := ground(site)
	told(t, files, "projects", "apply", "--yes")
	files.Lay(".spwn/agents/neo/CLAUDE.md", []byte("mine\n"), 0o644)
	rev, err := files.Read(context.Background(), "agents/rev.yaml", 1<<10)
	if err != nil {
		t.Fatal(err)
	}
	if err := files.Remove(context.Background(), "agents/rev.yaml", rev.Seen); err != nil {
		t.Fatal(err)
	}
	files.Folder(".spwn/agents/old")
	drift := `{"project":"site","rows":[{"path":".spwn/agents/neo/CLAUDE.md","says":"changed by hand since apply wrote it"},{"path":".spwn/agents/old","says":"a run folder of an agent the project has no file of"},{"path":".spwn/agents/rev","says":"a run folder of an agent the project has no file of"}]}` + "\n"
	if said := told(t, files, "projects", "diff"); said != drift {
		t.Errorf("diff:\n %q\nwant %q", said, drift)
	}
	plan := `{"project":"site","valid":true,"issues":[],"adds":[],"overwrites":[{"agent":"neo","path":".spwn/agents/neo/CLAUDE.md","byHand":true}],"removes":[{"agent":"rev","path":".spwn/agents/rev/CLAUDE.md","byHand":false}]}` + "\n"
	if said := told(t, files, "projects", "plan"); said != plan {
		t.Errorf("plan:\n %q\nwant %q", said, plan)
	}
	if mine := holds(t, files, ".spwn/agents/neo/CLAUDE.md"); mine != "mine\n" {
		t.Errorf("a plan or a diff changed a file: %q", mine)
	}
	told(t, files, "projects", "apply", "--yes")
	if neo := holds(t, files, ".spwn/agents/neo/CLAUDE.md"); neo != "# neo\n" {
		t.Errorf("the overwrite was not made: %q", neo)
	}
	if _, _, isFile, _ := files.Holds(".spwn/agents/rev/CLAUDE.md"); isFile {
		t.Error("the removal was not made")
	}
}

// invariant: the record is read as untrusted: a path it holds outside a run folder is never read nor removed, and a
// record that does not read is no record.
func TestATamperedRecordIsNeitherReadNorObeyed(t *testing.T) {
	files := ground(with(site, ".spwn/applied.json", `{"notes.txt":"x","../outside":"y",".spwn/agents/neo/../../../notes.txt":"z"}`))
	told(t, files, "projects", "apply", "--yes")
	if notes := holds(t, files, "notes.txt"); notes != "not a project\n" {
		t.Errorf("a path of the record outside a run folder was touched: %q", notes)
	}
	files.Lay(".spwn/applied.json", []byte("{not json"), 0o644)
	plan := `{"project":"site","valid":true,"issues":[],"adds":[],"overwrites":[],"removes":[]}` + "\n"
	if said := told(t, files, "projects", "plan"); said != plan {
		t.Errorf("a record that does not read:\n %q\nwant %q", said, plan)
	}
}

// invariant: an apply that stops keeps the record of what it made, so the next plan does not call it by hand.
func TestAnApplyThatStopsKeepsTheRecordOfWhatItMade(t *testing.T) {
	files := ground(site)
	exit, _, _ := command.Program{Name: "spwn", Calls: project.Compose(refusing{files, ".spwn/agents/rev/"})}.Told(context.Background(), []string{"projects", "apply", "--yes"})
	if exit != 1 {
		t.Fatalf("exit %d", exit)
	}
	if record := holds(t, files, ".spwn/applied.json"); !strings.Contains(record, ".spwn/agents/neo/CLAUDE.md") || strings.Contains(record, "rev") {
		t.Errorf("the record kept: %q", record)
	}
	plan := `{"project":"site","valid":true,"issues":[],"adds":[{"agent":"rev","path":".spwn/agents/rev/CLAUDE.md","byHand":false}],"overwrites":[],"removes":[]}` + "\n"
	if said := told(t, files, "projects", "plan"); said != plan {
		t.Errorf("plan:\n %q\nwant %q", said, plan)
	}
}

type refusingTwice struct {
	refusing
	also string
}

func (r refusingTwice) Write(ctx context.Context, name string, data []byte, mode system.Permissions, seen system.Seen) error {
	if strings.HasPrefix(name, r.also) {
		return system.NotOwner.Of(name)
	}
	return r.refusing.Write(ctx, name, data, mode, seen)
}

// invariant: a change refused and the record refused after it are both said, and neither hides the other.
func TestAChangeAndTheRecordBothRefusedAreBothSaid(t *testing.T) {
	files := ground(site)
	calls := project.Compose(refusingTwice{refusing{files, ".spwn/agents/rev/"}, ".spwn/applied.json"})
	exit, _, refused := command.Program{Name: "spwn", Calls: calls}.Told(context.Background(), []string{"projects", "apply", "--yes"})
	want := "project.not-written: .spwn/agents/rev/CLAUDE.md, and the record .spwn/applied.json was not kept either: system.not-owner: .spwn/agents/rev/CLAUDE.md"
	if exit != 1 || refused != want {
		t.Errorf("exit %d, refused:\n %q\nwant %q", exit, refused, want)
	}
}

// invariant: each rule of the project is an issue of the plan: a bad name, a harness this build does not render, an
// agent's file that has no agent's name, and a project with no agent, which is advice alone.
func TestEachRuleOfTheDeclarationIsAnIssueOfThePlan(t *testing.T) {
	files := ground(map[string]string{"spwn.yaml": "name: Bad\nharness: vim\n", "agents/X.yaml": "kind: agent\n", "agents/neo.yaml": "kind: agent\n", "agents/neo/SOUL.md": "# neo\n"})
	said := told(t, files, "projects", "plan")
	for _, issue := range []string{
		`{"path":"spwn.yaml#name","says":"the name ` + "`Bad`" + ` is not a project's name"`,
		`{"path":"spwn.yaml#harness","says":"this build renders no agent for the harness ` + "`vim`" + `","repair":"name one of claude-code, codex","blocks":true}`,
		`{"path":"agents/X.yaml","says":"the agent ` + "`X`" + ` has no agent's name"`,
	} {
		if !strings.Contains(said, issue) {
			t.Errorf("the plan does not say %s:\n%s", issue, said)
		}
	}
	empty := told(t, ground(map[string]string{"spwn.yaml": "name: empty\n"}), "projects", "plan")
	if !strings.Contains(empty, `"valid":true`) || !strings.Contains(empty, `"path":"agents","says":"the project has no agent's file, so an apply writes nothing"`) {
		t.Errorf("a project with no agent: %s", empty)
	}
	strange := ground(map[string]string{"spwn.yaml": "name: odd\nworkers: []\n"})
	if exit, _, refused := (command.Program{Name: "spwn", Calls: project.Compose(strange)}).Told(context.Background(), []string{"projects", "show"}); exit != 2 || !strings.HasPrefix(refused, "project.bad-file: spwn.yaml: ") {
		t.Errorf("a key no rule knows was read: exit %d, %s", exit, refused)
	}
}

// invariant: a new project is written below its own folder alone, and nothing is written when its name is taken.
func TestANewProjectIsItsFolderAndNothingElse(t *testing.T) {
	files := ground(site)
	before := files.Names(".")
	told(t, files, "projects", "create", "web", "--harness", "codex")
	after := files.Names(".")
	if len(after) != len(before)+1 || !bytes.Contains([]byte(strings.Join(after, " ")), []byte("web")) {
		t.Errorf("the root went from %v to %v", before, after)
	}
	if declared := holds(t, files, "web/spwn.yaml"); declared != "name: web\nharness: codex\n" {
		t.Errorf("web/spwn.yaml: %q", declared)
	}
	if starter := holds(t, files, "web/agents/neo.yaml"); starter != "kind: agent\nsummary: A generalist agent of web.\n" {
		t.Errorf("web/agents/neo.yaml: %q", starter)
	}
	if said := told(t, files, "projects", "show", "web"); !strings.Contains(said, `"harness":"codex"`) {
		t.Errorf("show of the new project: %s", said)
	}
}

// invariant: the agents of a project are its agents' files and nothing else: a prompt with no file beside it is no
// agent, a hidden file is none, and each one is rendered by the project's harness.
func TestTheAgentsOfAProjectComeFromTheirFiles(t *testing.T) {
	files := ground(map[string]string{
		"spwn.yaml":            "name: site\nharness: codex\n",
		"agents/neo.yaml":      "kind: agent\nsummary: neo writes\n",
		"agents/neo/SOUL.md":   "# neo\n",
		"agents/rev.yaml":      "kind: agent\nsummary: rev reviews\n",
		"agents/rev/SOUL.md":   "# rev\n",
		"agents/ghost/SOUL.md": "# ghost\n",
		"agents/.hidden.yaml":  "kind: agent\n",
	})
	plan := `{"project":"site","valid":true,"issues":[],"adds":[{"agent":"neo","path":".spwn/agents/neo/AGENTS.md","byHand":false},{"agent":"rev","path":".spwn/agents/rev/AGENTS.md","byHand":false}],"overwrites":[],"removes":[]}` + "\n"
	if said := told(t, files, "projects", "plan"); said != plan {
		t.Errorf("plan:\n %q\nwant %q", said, plan)
	}
	if said := told(t, files, "projects", "list"); !strings.Contains(said, `"folder":".","agents":2,`) {
		t.Errorf("list: %s", said)
	}
}

// invariant: spwn.yaml declares no agent: a file that still carries `agents` is refused whole, and the refusal names
// the agents' own files, where an agent is declared.
func TestASpwnYamlThatDeclaresAgentsIsRefused(t *testing.T) {
	files := ground(with(site, "spwn.yaml", "name: site\nagents:\n    neo: {}\n"))
	for _, args := range [][]string{{"projects", "show"}, {"projects", "plan"}, {"projects", "list"}} {
		exit, _, refused := command.Program{Name: "spwn", Calls: project.Compose(files)}.Told(context.Background(), args)
		if exit != 2 || !strings.HasPrefix(refused, "project.bad-file: spwn.yaml: ") || !strings.Contains(refused, "field agents not found") {
			t.Errorf("%v: exit %d, %s", args, exit, refused)
		}
	}
	if repair := contract.BadFile.Repair; !strings.Contains(repair, "agents/<name>.yaml, never in spwn.yaml") {
		t.Errorf("the refusal does not name the agents' files: %s", repair)
	}
}

// invariant: a prompt is copied as written and its imports are never followed, so a relative `@` import, beside it
// or above it, names no file from the run folder; the README's Never says so.
func TestARelativeImportOfAPromptIsNotCarriedIntoTheRunFolder(t *testing.T) {
	imports := with(with(with(site, "agents/neo/SOUL.md", "# neo\n@style.md\n@../shared.md\n"), "agents/neo/style.md", "terse\n"), "agents/shared.md", "shared\n")
	files := ground(imports)
	told(t, files, "projects", "apply", "--yes")
	if copied := holds(t, files, ".spwn/agents/neo/CLAUDE.md"); copied != imports["agents/neo/SOUL.md"] {
		t.Fatalf("the run folder holds %q, not the prompt", copied)
	}
	for _, imported := range []string{"style.md", "../shared.md"} {
		if _, _, isFile, _ := files.Holds(path.Join(".spwn/agents/neo", imported)); isFile {
			t.Errorf("@%s was carried into the run folder", imported)
		}
	}
}
