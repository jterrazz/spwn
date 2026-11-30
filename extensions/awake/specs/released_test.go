package specs_test

import (
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/awake"
)

// invariant: while the released Spwn still runs This Mac, nothing keeps it awake or lets it sleep from here, its lid
// included: each is refused before a program runs.
func TestAwakeHoldsNothingOnThisMacWhileTheReleasedSpwnRunsIt(t *testing.T) {
	for _, words := range [][]string{{"awake", "keep", "4h"}, {"awake", "keep", "4h", "--lid"}, {"awake", "off"}} {
		mac := extensiontest.NewMachine(extension.ThisMac, awake.Extension()).BesideReleased()
		exit, _, refused := mac.Command(words...)
		if exit == 0 || refused != "extension.released: awake."+words[1] || len(mac.Ran) != 0 {
			t.Errorf("%v: exit %d, refused %q, ran %q; want extension.released and nothing run", words, exit, refused, mac.Ran)
		}
	}
}
