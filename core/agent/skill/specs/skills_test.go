package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/agent/skill"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
)

// value: a project made for one run, its files laid from outside, and the calls of the brick on it, through the
// real door. Its root is the temporary folder resolved, as the door names it: on darwin that folder lies under a
// link, `/var` to `/private/var`.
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

func (p project) holds(name string) string {
	data, err := os.ReadFile(p.at(name))
	if err != nil {
		return "<absent>"
	}
	return string(data)
}

// value: a skill as `skills create` lays one, its front matter naming it.
func (p project) skill(name string) {
	p.lay("skills/"+name+".yaml", "kind: skill\nsummary: reads "+name+"\n")
}

func (p project) told(args ...string) (failure.Exit, string, string) {
	return p.toldOf(yours, args...)
}

func (p project) toldOf(whose skill.Whose, args ...string) (failure.Exit, string, string) {
	program := command.Program{Name: "spwn", Calls: skill.Compose(p.root, contracttest.Door, whose)}
	exit, answered, refused := program.Told(context.Background(), args)
	return exit, strings.ReplaceAll(answered, p.root, "<project>"), strings.ReplaceAll(refused, p.root, "<project>")
}

// value: a folder that is no project, so its skills are the owner's own Library's.
func yours(context.Context) (string, error) { return "", nil }

// invariant: inside a project the skills are the project's, and the list says which; outside one they are the
// owner's own Library's, and it names no project; a project that cannot be told fails the list, never guessed.
func TestTheSkillsOfAProjectAreItsAndOutsideOneTheOwnersLibrarys(t *testing.T) {
	for _, each := range []struct {
		whose             skill.Whose
		exit              failure.Exit
		answered, refused string
	}{
		{func(context.Context) (string, error) { return "site", nil }, 0, `{"skills":[{"name":"paper","description":"reads paper","file":"<project>/skills/paper.yaml"}],"project":"site"}` + "\n", ""},
		{yours, 0, `{"skills":[{"name":"paper","description":"reads paper","file":"<project>/skills/paper.yaml"}]}` + "\n", ""},
		{func(context.Context) (string, error) { return "", failure.Mode{Code: "test.bad-file"}.Of("spwn.yaml") }, 1, "", "skill.files-failed: <project>: test.bad-file: spwn.yaml"},
	} {
		p := newProject(t)
		p.skill("paper")
		if exit, answered, refused := p.toldOf(each.whose, "skills", "list"); exit != each.exit || answered != each.answered || refused != each.refused {
			t.Errorf("exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", exit, each.exit, answered, each.answered, refused, each.refused)
		}
	}
}

// invariant: every declared outcome of every call of the brick, once, through the command derived from its
// declaration, on a project of its own through the real door. The streams are exact.
func TestEveryDeclaredOutcomeOfTheSkillsAsFiles(t *testing.T) {
	outside := t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, "theirs.md"), []byte("---\nname: theirs\n---\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	made := `{"name":"focus","description":"One line of what this skill does.","file":"<project>/skills/focus.yaml","text":"kind: skill\nsummary: One line of what this skill does.\ninstructions: |\n    ## When to use\n\n    What makes an agent reach for this skill.\n\n    ## Steps\n\n    1. The first step.\n"}` + "\n"
	outcomes := []struct {
		call, outcome string
		ground        func(p project)
		args          []string
		exit          failure.Exit
		answered      string
		refused       string
	}{
		{"skills.list", "done", func(p project) {
			p.skill("paper")
			p.lay("skills/notes.txt", "ignore")
			p.lay("skills/prose.md", "kind: skill\nsummary: a file the Library does not lay\n")
			p.lay("skills/plugin.yaml", "kind: plugin\nsummary: a file of another kind\n")
			p.lay("skills/Bad.Name.yaml", "kind: skill\n")
			p.link(filepath.Join(outside, "theirs.md"), "skills/away.yaml")
		}, []string{"skills", "list"}, 0,
			`{"skills":[{"name":"Bad.Name","unreached":"a name no skill takes, which no command reaches"},{"name":"away","unreached":"a link, which is never followed"},{"name":"paper","description":"reads paper","file":"<project>/skills/paper.yaml"}]}` + "\n", ""},
		{"skills.list", "none", func(project) {}, []string{"skills", "list"}, 0, `{"skills":[]}` + "\n", ""},
		{"skills.list", "skill.unsafe", func(p project) { p.link(outside, "skills") }, []string{"skills", "list"}, 2, "", "skill.unsafe: skills: system.link: skills"},
		{"skills.list", "skill.files-failed", func(p project) { _ = os.RemoveAll(p.root) }, []string{"skills", "list"}, 1, "",
			"skill.files-failed: <project>: system.no-folder: <project>: lstat <project>: no such file or directory"},
		{"skills.show", "done", func(p project) { p.skill("paper") }, []string{"skills", "show", "paper"}, 0,
			`{"name":"paper","description":"reads paper","file":"<project>/skills/paper.yaml","text":"kind: skill\nsummary: reads paper\n"}` + "\n", ""},
		{"skills.show", "skill.bad-name", func(project) {}, []string{"skills", "show", "../paper"}, 2, "", "skill.bad-name: ../paper"},
		{"skills.show", "skill.not-found", func(p project) { p.lay("skills/plugin.yaml", "kind: plugin\n") }, []string{"skills", "show", "plugin"}, 2, "", "skill.not-found: plugin"},
		{"skills.show", "skill.unsafe", func(p project) { p.link(filepath.Join(outside, "theirs.md"), "skills/paper.yaml") },
			[]string{"skills", "show", "paper"}, 2, "", "skill.unsafe: paper: system.link: skills/paper.yaml"},
		{"skills.show", "skill.files-failed", func(p project) { p.lay("skills/paper.yaml", strings.Repeat("x", 1<<20+1)) },
			[]string{"skills", "show", "paper"}, 1, "", "skill.files-failed: paper: system.too-large: skills/paper.yaml"},
		{"skills.create", "done", func(project) {}, []string{"skills", "create", "focus"}, 0, made, ""},
		{"skills.create", "skill.bad-name", func(project) {}, []string{"skills", "create", "Focus"}, 2, "", "skill.bad-name: Focus"},
		{"skills.create", "skill.exists", func(p project) { p.lay("skills/focus.yaml", "mine") }, []string{"skills", "create", "focus"}, 2, "", "skill.exists: focus"},
		{"skills.create", "skill.unsafe", func(p project) { p.link(outside, "skills") }, []string{"skills", "create", "focus"}, 2, "", "skill.unsafe: focus: system.link: skills/focus.yaml"},
		{"skills.create", "skill.files-failed", func(p project) { _ = os.RemoveAll(p.root) }, []string{"skills", "create", "focus"}, 1, "",
			"skill.files-failed: <project>: system.no-folder: <project>: lstat <project>: no such file or directory"},
		{"skills.delete", "done", func(p project) { p.skill("paper") }, []string{"skills", "delete", "paper", "--confirm", "paper"}, 0, `{"name":"paper"}` + "\n", ""},
		{"skills.delete", "skill.bad-name", func(project) {}, []string{"skills", "delete", "..", "--confirm", ".."}, 2, "", "skill.bad-name: .."},
		{"skills.delete", "skill.not-found", func(project) {}, []string{"skills", "delete", "paper", "--confirm", "paper"}, 2, "", "skill.not-found: paper"},
		{"skills.delete", "skill.unsafe", func(p project) { p.skill("paper"); _ = os.Chmod(p.at("skills"), 0o777) },
			[]string{"skills", "delete", "paper", "--confirm", "paper"}, 2, "", "skill.unsafe: paper: system.open-folder: skills/paper.yaml"},
		{"skills.delete", "skill.files-failed", func(p project) { p.lay("skills/paper.yaml", strings.Repeat("x", 1<<20+1)) },
			[]string{"skills", "delete", "paper", "--confirm", "paper"}, 1, "", "skill.files-failed: paper: system.too-large: skills/paper.yaml"},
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
	for _, handler := range skill.Compose(t.TempDir(), contracttest.Door, yours) {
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

// invariant: a project keeps its skills in its own `skills` folder, one file each, made there by `skills create`.
func TestAProjectKeepsItsSkillsInItsSkillsFolder(t *testing.T) {
	p := newProject(t)
	if exit, _, refused := p.told("skills", "create", "focus"); exit != 0 {
		t.Fatalf("create: %d %s", exit, refused)
	}
	if !strings.HasPrefix(p.holds("skills/focus.yaml"), "kind: skill\n") {
		t.Errorf("got %q", p.holds("skills/focus.yaml"))
	}
}

// invariant: a name that is not one name reaches no file: a separator, a dot, a letter of another case or of another
// script, and a verb, each refused by its letters before any file is opened, and nothing outside is touched.
func TestANameThatIsNotOneNameReachesNoSkill(t *testing.T) {
	outside := t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, "theirs.md"), []byte("---\nname: theirs\n---\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"../theirs", outside + "/theirs", "a/b", ".", "..", ".hidden", "Paper", "pаper", "paper.md", "-paper", "list", "", strings.Repeat("a", 64)} {
		for _, verb := range []string{"show", "create", "delete"} {
			p := newProject(t)
			args := []string{"skills", verb, name}
			if verb == "delete" {
				args = append(args, "--confirm", name)
			}
			if exit, _, refused := p.told(args...); exit != 2 || !strings.HasPrefix(refused, "skill.bad-name") {
				t.Errorf("%s %q: %d %s", verb, name, exit, refused)
			}
			if _, err := os.Stat(p.at("skills")); !os.IsNotExist(err) {
				t.Errorf("%s %q made the skills folder", verb, name)
			}
		}
	}
	if data, _ := os.ReadFile(filepath.Join(outside, "theirs.md")); string(data) != "---\nname: theirs\n---\n" {
		t.Errorf("outside changed: %q", data)
	}
}

// invariant: a skill whose file is a link is neither deleted nor written through, and what it names is untouched.
func TestASkillBehindALinkIsNeitherWrittenNorRemovedThrough(t *testing.T) {
	outside := t.TempDir()
	theirs := filepath.Join(outside, "theirs.md")
	if err := os.WriteFile(theirs, []byte("---\nname: theirs\n---\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	p := newProject(t)
	p.link(theirs, "skills/paper.yaml")
	if exit, _, refused := p.told("skills", "delete", "paper", "--confirm", "paper"); exit != 2 || !strings.HasPrefix(refused, "skill.unsafe") {
		t.Errorf("delete: %d %s", exit, refused)
	}
	if exit, _, refused := p.told("skills", "create", "paper"); exit != 2 || !strings.HasPrefix(refused, "skill.") {
		t.Errorf("create: %d %s", exit, refused)
	}
	q := newProject(t)
	q.link(outside, "skills")
	if exit, _, refused := q.told("skills", "create", "focus"); exit != 2 || !strings.HasPrefix(refused, "skill.unsafe") {
		t.Errorf("create through a linked folder: %d %s", exit, refused)
	}
	if entries, _ := os.ReadDir(outside); len(entries) != 1 {
		t.Errorf("outside holds %v", entries)
	}
	if data, _ := os.ReadFile(theirs); string(data) != "---\nname: theirs\n---\n" {
		t.Errorf("outside changed: %q", data)
	}
}
