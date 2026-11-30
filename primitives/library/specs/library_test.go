package specs_test

import (
	"context"
	"io/fs"
	"strings"
	"testing"
	"testing/fstest"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/primitives/library"
	"spwn.sh/primitives/library/contract"
	"spwn.sh/primitives/library/internal/application"
	"spwn.sh/primitives/library/internal/application/gateway"
	"spwn.sh/primitives/library/specs/fake"
)

func file(text string) *fstest.MapFile { return &fstest.MapFile{Data: []byte(text)} }

var shipped = fstest.MapFS{
	"plugins/git.yaml":       file("kind: plugin\nsummary: Git.\n"),
	"packs/agent-ready.yaml": file("kind: pack\nsummary: Ready.\nplugins: ['@spwn/git']\n"),
}

const (
	tools = "https://github.com/acme/tools.git"
	kits  = "https://github.com/acme/kits.git"
)

func reachable() *fake.Copies {
	copies := fake.NewCopies()
	copies.Reachable[tools] = &fake.Repository{Commits: []fake.Commit{
		{ID: "c1", Files: fstest.MapFS{"plugins/lint.yaml": file("kind: plugin\nsummary: Lint.\n")}},
	}}
	copies.Reachable[kits] = &fake.Repository{Commits: []fake.Commit{
		{ID: "k1", Files: fstest.MapFS{"kits/old.yaml": file("kind: kit\n")}},
	}}
	return copies
}

// value: every call of the Library over the sources it is handed, the four it owes included, bound here as the
// brick that keeps the sources will bind them.
func over(shipped fs.FS, yours gateway.Yours, followed gateway.Followed, copies gateway.Copies) []call.Handler {
	uses := application.Library{Shipped: shipped, Yours: yours, Followed: followed, Copies: copies}
	return append(library.Over(uses),
		call.Bind(contract.SourcesOf, uses.Sources),
		call.Bind(contract.Add, uses.Add),
		call.Bind(contract.Remove, uses.Remove),
		call.Bind(contract.Update, uses.Update),
	)
}

type outcome struct {
	call     string
	outcome  string
	calls    []call.Handler
	args     []string
	exit     failure.Exit
	answered string
	refused  string
}

// invariant: every declared outcome of every call of the Library, once, through the command derived from its
// declaration, over three sources in memory. What the command answers is exact.
func TestEveryDeclaredOutcomeOfTheLibrary(t *testing.T) {
	yours := fake.NewYours(map[string]string{
		"packs/web.yaml":    "kind: pack\nsummary: Web.\nplugins: ['@spwn/git', 'mine']\n",
		"plugins/mine.yaml": "kind: plugin\nsummary: Mine.\n",
	})
	yours.Folders["./broken"] = fstest.MapFS{"kits/old.yaml": file("kind: kit\n")}
	copies := reachable()
	followed := fake.NewFollowed()
	world := over(shipped, yours, followed, copies)
	burnt := &fake.Yours{Files: fstest.MapFS{}, Broken: true}
	onFire := over(shipped, burnt, &fake.Followed{Broken: true}, fake.NewCopies())
	ghost := over(shipped, fake.NewYours(nil), fake.NewFollowed(gateway.Source{Name: "ghost", Address: tools, Commit: "c0"}), fake.NewCopies())
	fresh := over(shipped, burnt, fake.NewFollowed(), fake.NewCopies())
	outcomes := []outcome{
		{"library.list", "done", world, []string{"library", "list", "--source", "spwn"}, 0,
			`{"sources":[{"source":"spwn","kinds":[{"kind":"plugin","files":[{"name":"@spwn/git","summary":"Git."}]},{"kind":"pack","files":[{"name":"@spwn/agent-ready","summary":"Ready."}]}]}]}` + "\n", ""},
		{"library.list", "library.bad-kind", world, []string{"library", "list", "--kind", "kit"}, 2, "",
			"library.bad-kind: kit: a kit is a plugin pack now: write `kind: pack`, in `packs/`"},
		{"library.list", "library.no-source", world, []string{"library", "list", "--source", "nope"}, 2, "", "library.no-source: nope"},
		{"library.list", "library.unreadable", ghost, []string{"library", "list"}, 1, "", "library.unreadable: ghost: file does not exist"},
		{"library.show", "done", world, []string{"library", "show", "@spwn/git"}, 0,
			`{"name":"@spwn/git","source":"spwn","kind":"plugin","path":"@spwn/plugins/git.yaml","summary":"Git.","names":[],"usedBy":["web","@spwn/agent-ready"],"text":"kind: plugin\nsummary: Git.\n"}` + "\n", ""},
		{"library.show", "library.bad-name", world, []string{"library", "show", "Git"}, 2, "", "library.bad-name: Git"},
		{"library.show", "library.no-file", world, []string{"library", "show", "@spwn/mine"}, 2, "", "library.no-file: @spwn/mine"},
		{"library.show", "library.no-source", world, []string{"library", "show", "@nope/git"}, 2, "", "library.no-source: nope"},
		{"library.show", "library.unreadable", ghost, []string{"library", "show", "@ghost/lint"}, 1, "", "library.unreadable: ghost: file does not exist"},
		{"library.new", "done", world, []string{"library", "new", "pack", "tools"}, 0, `{"name":"tools","path":"/yours/packs/tools.yaml"}` + "\n", ""},
		{"library.new", "library.bad-kind", world, []string{"library", "new", "gadget", "tools"}, 2, "", "library.bad-kind: gadget"},
		{"library.new", "library.bad-name", world, []string{"library", "new", "pack", "@spwn/tools"}, 2, "", "library.bad-name: @spwn/tools: a file of yours has a bare name"},
		{"library.new", "library.exists", world, []string{"library", "new", "plugin", "web"}, 2, "", "library.exists: web"},
		{"library.new", "library.unreadable", fresh, []string{"library", "new", "pack", "tools"}, 1, "", "library.unreadable: packs/tools.yaml: the disk is on fire"},
		{"library.copy", "done", world, []string{"library", "copy", "@spwn/agent-ready"}, 0, `{"name":"agent-ready","path":"/yours/packs/agent-ready.yaml"}` + "\n", ""},
		{"library.copy", "library.bad-name", world, []string{"library", "copy", "@spwn/git", "My"}, 2, "", "library.bad-name: My"},
		{"library.copy", "library.no-file", world, []string{"library", "copy", "@spwn/zed"}, 2, "", "library.no-file: @spwn/zed"},
		{"library.copy", "library.no-source", world, []string{"library", "copy", "@nope/zed"}, 2, "", "library.no-source: nope"},
		{"library.copy", "library.exists", world, []string{"library", "copy", "@spwn/git", "mine"}, 2, "", "library.exists: mine"},
		{"library.copy", "library.unreadable", fresh, []string{"library", "copy", "@spwn/git"}, 1, "", "library.unreadable: plugins/git.yaml: the disk is on fire"},
		{"library.edit", "done", world, []string{"library", "edit", "web"}, 0, `{"name":"web","path":"/yours/packs/web.yaml"}` + "\n", ""},
		{"library.edit", "library.bad-name", world, []string{"library", "edit", "../web"}, 2, "", "library.bad-name: ../web"},
		{"library.edit", "library.not-yours", world, []string{"library", "edit", "@spwn/git"}, 2, "", "library.not-yours: @spwn/git"},
		{"library.edit", "library.no-file", world, []string{"library", "edit", "zed"}, 2, "", "library.no-file: zed"},
		{"library.validate", "done", world, []string{"library", "validate"}, 0, `{"checked":4}` + "\n", ""},
		{"library.validate", "library.bad-name", world, []string{"library", "validate", "Web"}, 2, "", "library.bad-name: Web"},
		{"library.validate", "library.no-file", world, []string{"library", "validate", "@spwn/zed"}, 2, "", "library.no-file: @spwn/zed"},
		{"library.validate", "library.no-source", world, []string{"library", "validate", "@nope/zed"}, 2, "", "library.no-source: nope"},
		{"library.validate", "library.invalid", world, []string{"library", "validate", "./broken"}, 2, "",
			"library.invalid: ./broken\nkits/: is no kind now: a kit is a plugin pack now: its folder is `packs/`"},
		{"library.validate", "library.unreadable", world, []string{"library", "validate", "./absent"}, 1, "", "library.unreadable: ./absent: file does not exist"},
		{"sources.list", "done", world, []string{"sources", "list"}, 0, `{"sources":[]}` + "\n", ""},
		{"sources.list", "sources.unkept", onFire, []string{"sources", "list"}, 1, "", "sources.unkept: the disk is on fire"},
		{"sources.add", "done", world, []string{"sources", "add", "acme", tools}, 0, `{"name":"acme","url":"` + tools + `","folder":"","commit":"c1"}` + "\n", ""},
		{"sources.add", "library.bad-name", world, []string{"sources", "add", "Acme", tools}, 2, "", "library.bad-name: Acme"},
		{"sources.add", "sources.reserved", world, []string{"sources", "add", "spwn", tools}, 2, "", "sources.reserved: spwn"},
		{"sources.add", "sources.bad-address", world, []string{"sources", "add", "local", "file:///srv/tools"}, 2, "", "sources.bad-address: file:///srv/tools"},
		{"sources.add", "sources.signed-address", world, []string{"sources", "add", "acme", "https://me:secret@github.com/acme/tools.git"}, 2, "",
			"sources.signed-address: https://…@github.com/acme/tools.git"},
		{"sources.add", "sources.taken", world, []string{"sources", "add", "acme", kits}, 2, "", "sources.taken: acme"},
		{"sources.add", "sources.unreachable", world, []string{"sources", "add", "gone", "https://github.com/acme/gone.git"}, 1, "",
			"sources.unreachable: gone: the repository could not be reached or signed in to"},
		{"sources.add", "library.invalid", world, []string{"sources", "add", "old", kits}, 2, "",
			"library.invalid: old\nkits/: is no kind now: a kit is a plugin pack now: its folder is `packs/`"},
		{"sources.add", "sources.unkept", onFire, []string{"sources", "add", "acme", tools}, 1, "", "sources.unkept: acme: the disk is on fire"},
		{"library.list", "done, a shared source", world, []string{"library", "list", "--source", "acme"}, 0,
			`{"sources":[{"source":"acme","kinds":[{"kind":"plugin","files":[{"name":"@acme/lint","summary":"Lint."}]}]}]}` + "\n", ""},
		{"sources.list", "done, one followed", world, []string{"sources", "list"}, 0, `{"sources":[{"name":"acme","url":"` + tools + `","folder":"","commit":"c1"}]}` + "\n", ""},
		{"sources.update", "done", world, []string{"sources", "update", "acme"}, 0, `{"sources":[{"name":"acme","from":"c1","to":"c1","changed":[]}]}` + "\n", ""},
		{"sources.update", "sources.not-followed", world, []string{"sources", "update", "nope"}, 2, "", "sources.not-followed: nope"},
		{"sources.update", "sources.unreachable", ghost, []string{"sources", "update"}, 1, "", "sources.unreachable: ghost: the repository could not be reached or signed in to"},
		{"sources.update", "sources.unkept", onFire, []string{"sources", "update"}, 1, "", "sources.unkept: the disk is on fire"},
		{"sources.remove", "done", world, []string{"sources", "remove", "acme", "--yes"}, 0, `{"name":"acme","pointed":[]}` + "\n", ""},
		{"sources.remove", "sources.not-followed", world, []string{"sources", "remove", "acme", "--yes"}, 2, "", "sources.not-followed: acme"},
		{"sources.remove", "sources.unkept", onFire, []string{"sources", "remove", "acme", "--yes"}, 1, "", "sources.unkept: acme: the disk is on fire"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := command.Program{Name: "spwn", Calls: o.calls}.Told(context.Background(), o.args)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, handler := range world {
		meta := handler.Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
	if !strings.Contains(string(yours.Files["packs/agent-ready.yaml"].Data), "plugins: ['@spwn/git']") {
		t.Errorf("the copy is not the shipped file byte for byte: %q", yours.Files["packs/agent-ready.yaml"].Data)
	}
}
