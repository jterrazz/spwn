package specs_test

import (
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts"
)

// invariant: while the released Spwn still runs This Mac, no account is signed in or out there: the tools' files of
// the home are shared with it, so each is refused before a program runs.
func TestAccountsSignNothingOnThisMacWhileTheReleasedSpwnRunsIt(t *testing.T) {
	for _, words := range [][]string{{"accounts", "sign-in", "github"}, {"accounts", "sign-out", "github"}} {
		mac := extensiontest.NewMachine(extension.ThisMac, accounts.Extension()).BesideReleased()
		exit, _, refused := mac.Command(words...)
		if exit == 0 || refused != "extension.released: accounts."+words[1] || len(mac.Ran) != 0 {
			t.Errorf("%v: exit %d, refused %q, ran %q; want extension.released and nothing run", words, exit, refused, mac.Ran)
		}
	}
}
