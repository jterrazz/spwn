package specs_test

import (
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/servers"
)

// invariant: while the released Spwn still runs This Mac, it is made no server and unmade none: each is refused
// before a program runs.
func TestServersChangeNothingOnThisMacWhileTheReleasedSpwnRunsIt(t *testing.T) {
	for _, words := range [][]string{{"servers", "enable"}, {"servers", "disable", "--yes"}} {
		mac := extensiontest.NewMachine(extension.ThisMac, servers.Extension()).BesideReleased()
		exit, _, refused := mac.Command(words...)
		if exit == 0 || refused != "extension.released: servers."+words[1] || len(mac.Ran) != 0 {
			t.Errorf("%v: exit %d, refused %q, ran %q; want extension.released and nothing run", words, exit, refused, mac.Ran)
		}
	}
}
