package specs_test

import (
	"encoding/json"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/engine/system/specs/contracttest"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/released"
)

// invariant: an apply handed the digest of the plan a person read runs that plan or nothing. The owner changes his
// file between the plan and the apply: the apply is refused, runs nothing and asks no right; read again, the new plan
// runs.
func TestAnApplyRunsOnlyThePlanThatWasRead(t *testing.T) {
	project := systemfake.NewFiles()
	project.Lay("Machinefile", []byte("greeting: hello\n"), 0o644)
	root := &held{}
	dev := extensiontest.NewMachine("dev", machinefile.Compose(project, []extension.Key{greeting, admin}, root.port)).On(systems.Ubuntu().With(say()))
	read := func() string {
		t.Helper()
		exit, answered, refused := dev.Command("machinefile", "plan", "--on", "dev", "Machinefile")
		var plan contract.Plan
		if exit != 0 || json.Unmarshal([]byte(answered), &plan) != nil {
			t.Fatalf("the plan: exit %d: %s", exit, refused)
		}
		return plan.Digest
	}
	shown := read()
	project.Lay("Machinefile", []byte("greeting: hello\nadmin: git\n"), 0o644)
	exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--seen", shown, "--yes")
	if exit != 2 || refused != "machinefile.plan-changed: "+shown || len(dev.Ran) > 0 || len(root.asked) > 0 {
		t.Errorf("an apply of a plan that changed since it was read: exit %d: %s; ran %q, asked %q", exit, refused, dev.Ran, root.asked)
	}
	again := read()
	if again == shown {
		t.Fatalf("a plan with two more steps has the digest it had: %s", again)
	}
	if exit, _, refused := dev.Command("machinefile", "apply", "--on", "dev", "Machinefile", "--seen", again, "--yes"); exit != 0 || len(root.asked) != 1 {
		t.Errorf("the plan read again: exit %d: %s; asked %q", exit, refused, root.asked)
	}
}

// invariant: the Machinefile is the owner's, and before Spwn Next replaces the released Spwn on this Mac its tree is
// the released Spwn's: in a home seeded with that whole tree and the owner's own Machinefile, this Mac is made to follow
// the file, planned, compared, applied, updated and made to stop following it, and every file of the home is the same
// bytes with the same mode, the owner's file among them: its comments, its blank lines, its quotes, its order and its
// spacing, around the key an update moves as much as anywhere else.
func TestTheOwnersFileAndTheReleasedTreeAreTheSameBytesAfterEveryCall(t *testing.T) {
	files := maps.Clone(released.Tree)
	files["Machinefile"] = "# mine, kept by hand\n\ntools: [ git,   {node: {version: '^22'}} ]   # in my order\n\n# the word of the morning\ngreeting:    \"hello\"   # said each morning\n# end\n"
	home := t.TempDir()
	for name, content := range files {
		at := filepath.Join(home, name)
		if err := os.MkdirAll(filepath.Dir(at), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	seen := laid(t, home)
	door, err := contracttest.Door(home)
	if err != nil {
		t.Fatal(err)
	}
	mac := extensiontest.NewMachine(extension.ThisMac, machinefile.Compose(door, []extension.Key{greeting, tools}, nil)).On(systems.Ubuntu().With(say()))
	for _, args := range [][]string{
		{"follow", "--on", extension.ThisMac, "Machinefile"},
		{"plan", "--on", extension.ThisMac},
		{"diff", "--on", extension.ThisMac, "--files"},
		{"apply", "--on", extension.ThisMac, "--seen", digest(extension.ThisMac, "Machinefile", contract.Step{Key: "greeting", Does: "say hello to " + extension.ThisMac, Run: "say hello"}), "--yes"},
		{"update", "--on", extension.ThisMac, "--seen", digest(extension.ThisMac, "Machinefile", contract.Step{Key: "greeting", Does: "move hello on " + extension.ThisMac, Run: "say hello"}), "--yes"},
		{"explain", "--on", extension.ThisMac, "tools.node"},
		{"validate", "--on", extension.ThisMac, "Machinefile"},
		{"plan", "--on", extension.ThisMac, "--phase", "image"},
		{"unfollow", "--on", extension.ThisMac, "--yes"},
	} {
		if exit, _, refused := mac.Command(append([]string{"machinefile"}, args...)...); exit != 0 {
			t.Errorf("machinefile %s: exit %d: %s", args[0], exit, refused)
		}
	}
	if !slices.Equal(mac.Ran, []string{"say hello", "say hello"}) {
		t.Errorf("the apply and the update ran %q; want each its one step", mac.Ran)
	}
	if after := laid(t, home); !maps.Equal(seen, after) {
		t.Errorf("a call of the Machinefile changed a file of the home")
	}
}

// value: every file below a folder, by its path from it, as its mode and its bytes.
func laid(t *testing.T, home string) map[string]string {
	t.Helper()
	files := map[string]string{}
	err := filepath.WalkDir(home, func(at string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		read, err := os.ReadFile(at)
		files[strings.TrimPrefix(at, home+"/")] = info.Mode().String() + " " + string(read)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return files
}
