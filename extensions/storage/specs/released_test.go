package specs_test

import (
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage"
)

// invariant: while the released Spwn still runs This Mac, storage frees, erases and moves nothing there: each is
// refused before a program runs, and no folder of the home is reached.
func TestStorageActsNothingOnThisMacWhileTheReleasedSpwnRunsIt(t *testing.T) {
	for _, words := range [][]string{
		{"storage", "free", "--yes"},
		{"storage", "erase", "npm", "--confirm", "npm"},
		{"storage", "move", "npm", "--confirm", "npm"},
	} {
		mac := extensiontest.NewMachine(extension.ThisMac, storage.Extension()).Homed(t.TempDir()).BesideReleased()
		exit, _, refused := mac.Command(words...)
		if exit == 0 || refused != "extension.released: storage."+words[1] || len(mac.Ran) != 0 {
			t.Errorf("%v: exit %d, refused %q, ran %q; want extension.released and nothing run", words, exit, refused, mac.Ran)
		}
	}
}
