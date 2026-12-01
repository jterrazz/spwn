package specs_test

import (
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/extensions/storage"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/specs/systems"
)

// invariant: a free empties the folders its table names, each handed to the shell as a word of its own below the
// home, and no pattern: what it removes is what the table says, never what a glob of the home matches.
func TestAFreeRemovesTheFoldersItNamesAndMatchesNoPattern(t *testing.T) {
	if len(contract.Rebuilt) == 0 {
		t.Fatal("the table of what a free empties names no folder")
	}
	for _, folder := range contract.Rebuilt {
		if folder == "" || strings.ContainsAny(folder, "*?[]{}~$`\\\"'") || strings.HasPrefix(folder, "/") || slices.Contains(strings.Split(folder, "/"), "..") {
			t.Errorf("the folder %q is no plain path below the home", folder)
		}
	}
	dev := extensiontest.NewMachine("dev", storage.Extension()).On(systems.Ubuntu())
	exit, _, _ := dev.Command("storage", "free", "--on", "dev", "--yes")
	if len(dev.Ran) == 0 {
		t.Fatalf("exit %d, and the free ran nothing", exit)
	}
	freed := dev.Ran[0]
	for _, folder := range contract.Rebuilt {
		if !strings.HasSuffix(freed, " "+folder) && !strings.Contains(freed, " "+folder+" ") {
			t.Errorf("the free ran %q, which does not name %s as a word of its own", freed, folder)
		}
	}
	if strings.ContainsAny(freed, "*?[") {
		t.Errorf("the free ran %q, which matches a pattern", freed)
	}
}
