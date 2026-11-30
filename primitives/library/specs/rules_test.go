package specs_test

import (
	"strings"
	"testing"
	"testing/fstest"

	"spwn.sh/primitives/library/internal/application"
	"spwn.sh/primitives/library/internal/domain"
)

// invariant: a name says its source and nothing else picks one: bare is the owner's, `@spwn/` ships, `@<source>/` is
// shared, and every other spelling is refused, never read as one of them.
func TestANameSaysItsSource(t *testing.T) {
	read := map[string]string{
		"agent-ready": "yours agent-ready", "@spwn/agent-ready": "spwn agent-ready", "@acme/lint": "acme lint",
		"ubuntu-24.04": "yours ubuntu-24.04",
	}
	for written, want := range read {
		name, err := domain.Named(written)
		if err != nil || name.Listed()+" "+name.Base != want || name.String() != written {
			t.Errorf("%s: read %+v, %v; want %s", written, name, err, want)
		}
	}
	for _, refused := range []string{"", "Agent", "@spwn", "@spwn/", "@yours/x", "@/x", "../x", "a..b", "@spwn/../x", "a/b", "@a/b/c", "-x", "@Spwn/x"} {
		if name, err := domain.Named(refused); err == nil {
			t.Errorf("%q is read as %+v, and it is no name of the Library", refused, name)
		}
	}
}

// invariant: a shared source is reached over https or ssh alone, and an address that carries a sign-in is refused
// without being said back.
func TestASourceIsReachedOverHttpsOrSshAlone(t *testing.T) {
	for _, accepted := range []string{
		"https://github.com/acme/tools.git", "ssh://git@github.com/acme/tools.git", "git@github.com:acme/tools.git", "github.com:acme/tools",
	} {
		if _, err := domain.Addressed(accepted); err != nil {
			t.Errorf("%s is refused: %v", accepted, err)
		}
	}
	for _, refused := range []string{
		"file:///srv/tools", "http://github.com/acme/tools.git", "git://github.com/acme/tools.git", "ext::sh -c touch% /tmp/x",
		"/srv/tools", "./tools", "../tools", "~/tools", "-uhelp", "fd::17", "https://", "ssh://:22/x",
	} {
		if _, err := domain.Addressed(refused); err == nil {
			t.Errorf("%s is accepted, and it is no https or ssh address", refused)
		}
	}
	for _, signed := range []string{"https://me:secret@github.com/a/b.git", "https://secret@github.com/a/b.git", "ssh://me:secret@github.com/a/b.git", "me:secret@github.com:a/b.git"} {
		_, err := domain.Addressed(signed)
		if err == nil || strings.Contains(err.Error(), "secret") {
			t.Errorf("%s: %v; want a refusal that does not say what it carried", signed, err)
		}
	}
	if !domain.Address("git@github.com:Acme/tools.git").Same("ssh://git@GitHub.com/Acme/tools/") {
		t.Error("the same repository written two ways is read as two")
	}
	if domain.Address("https://github.com/acme/tools.git").Same("https://github.com/acme/other.git") {
		t.Error("two repositories are read as one")
	}
}

// invariant: a source is read whole, and each fault of its layout is said of its file, in the order of the files.
func TestTheLayoutOfASourceIsSaidFileByFile(t *testing.T) {
	tree := fstest.MapFS{
		"README.md":                file("# A source\n"),
		"loose.yaml":               file("kind: plugin\n"),
		"kits/old.yaml":            file("kind: kit\n"),
		"gadgets/x.yaml":           file("kind: gadget\n"),
		"plugins/README.md":        file("# Plugins\n"),
		"plugins/git.yaml":         file("kind: plugin\nsummary: Git.\n"),
		"plugins/git/effect.go":    file("package git\n"),
		"plugins/lonely/effect.go": file("package lonely\n"),
		"plugins/named.yaml":       file("kind: plugin\nname: named\n"),
		"plugins/wrong.yaml":       file("kind: pack\n"),
		"plugins/bare.yaml":        file("summary: No kind.\n"),
		"plugins/notes.txt":        file("notes\n"),
		"plugins/Upper.yaml":       file("kind: plugin\n"),
		"plugins/numbered.yaml":    file("kind: plugin\nformat: 2\n"),
		"packs/old.yaml":           file("kind: kit\nkits: [x]\n"),
		"packs/far.yaml":           file("kind: pack\nplugins: ['@spwn/git', 'Bad Name']\n"),
		"templates/broken.yaml":    file("kind: template\nimage: [\n"),
	}
	_, faults := application.Read(tree)
	said := make([]string, len(faults))
	for i, fault := range faults {
		said[i] = fault.String()
	}
	want := []string{
		"gadgets/: is no kind of the Library; its folders are images, plugins, packs, templates, machinefiles, agents, teams, skills, workflows, projects",
		"kits/: is no kind now: a kit is a plugin pack now: its folder is `packs/`",
		"loose.yaml: a file of the Library lies in the folder of its kind, `<kind>/<name>.yaml`",
		"packs/far.yaml: names `Bad Name`, which is no name of the Library: a bare name for a file of yours, `'@spwn/<name>'` for one that ships, `'@<source>/<name>'` for a shared one",
		"packs/old.yaml: `kind: kit` is no kind now: a kit is a plugin pack now: write `kind: pack`, in `packs/`",
		"packs/old.yaml: `kits` is no key now: a kit is a plugin pack, so write `packs`",
		"plugins/Upper.yaml: its name is not lowercase letters, digits, dots and dashes",
		"plugins/bare.yaml: it has no `kind`: a file of plugins opens with `kind: plugin`",
		"plugins/lonely/: an entry is one file, `plugins/<name>.yaml`; a folder only carries the files of the entry named like it",
		"plugins/named.yaml: `name` is no key of a file of the Library: it is named by its file, so remove the line",
		"plugins/notes.txt: a kind holds its files, `<name>.yaml`, and its README alone",
		"plugins/numbered.yaml: `format` is no key of a file of the Library: a file says its kind and no number, so remove the line",
		"plugins/wrong.yaml: it says `kind: pack`, and a file of plugins says `kind: plugin`",
	}
	broken := "templates/broken.yaml: it is no YAML: "
	if len(said) != len(want)+1 || !strings.HasPrefix(said[len(said)-1], broken) {
		t.Fatalf("the faults said:\n%s", strings.Join(said, "\n"))
	}
	for i := range want {
		if said[i] != want[i] {
			t.Errorf("fault %d:\n said %s\n want %s", i, said[i], want[i])
		}
	}
}

// invariant: the program's own store holds the layout of every source, fault for fault none.
func TestWhatShipsHoldsTheLayout(t *testing.T) {
	if _, faults := application.Read(shipped); len(faults) > 0 {
		t.Errorf("the faults of a sound source: %v", faults)
	}
}
