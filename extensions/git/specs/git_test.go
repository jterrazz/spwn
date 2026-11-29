package specs_test

import (
	"testing"

	"spwn.sh/core/extension/extensiontest"
	"spwn.sh/extensions/git"
)

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, git.Extension())
}

// invariant: the extension gives one setting and nothing else: no call, no tab, no key. The core's own calls set it.
func TestItGivesOneSettingAndNothingElse(t *testing.T) {
	e := git.Extension()
	if len(e.Settings) != 1 || e.Settings[0].Name != "git-signing" || len(e.Calls)+len(e.Tabs)+len(e.Keys)+len(e.Checks)+len(e.Kinds) != 0 {
		t.Errorf("got %d settings, %d calls, %d tabs, %d keys, %d checks, %d kinds", len(e.Settings), len(e.Calls), len(e.Tabs), len(e.Keys), len(e.Checks), len(e.Kinds))
	}
}
