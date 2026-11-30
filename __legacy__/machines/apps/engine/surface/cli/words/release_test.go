package words_test

import (
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/words"
)

func TestARefusalBetweenTwoReleasesTellsThisStationToUpdate(t *testing.T) {
	word := words.Codes()[call.CallerTooOld]
	message, hint := word(&fail.Error{Code: call.CallerTooOld, Subject: "mac-mini", Detail: map[string]string{"version": "v0.22.0"}})
	if message != "mac-mini runs station v0.22.0: this station speaks only to its own release" || !strings.HasPrefix(hint, "update station here (") {
		t.Errorf("a newer release reads %q, %q", message, hint)
	}
}

func TestABuildOfNoReleaseIsNeverToldToUpdate(t *testing.T) {
	word := words.Codes()[call.CallerTooOld]
	for _, c := range []struct {
		refused       *fail.Error
		message, hint string
	}{
		{
			&fail.Error{Code: call.CallerTooOld, Subject: "mac-mini", Detail: map[string]string{"version": "v3.1.0", "build": "abc1234"}},
			"mac-mini runs station v3.1.0: this station is a build of no release (abc1234), which speaks only to such builds",
			"run the same build on both: a release here (curl -fsSL https://spwn.sh/install.sh | bash), or this build on mac-mini",
		},
		{
			&fail.Error{Code: call.CallerTooOld, Subject: "mac-mini", Detail: map[string]string{"version": "v3.1.0", "build": ""}},
			"mac-mini runs station v3.1.0: this station is a build of no release, which speaks only to such builds",
			"run the same build on both: a release here (curl -fsSL https://spwn.sh/install.sh | bash), or this build on mac-mini",
		},
		{
			&fail.Error{Code: call.CallerTooOld, Detail: map[string]string{"version": "v3.1.0", "far": "dev"}},
			"the far station is a build of no release (dev), which speaks only to such builds, never to station v3.1.0",
			"run the same build on both: this release there, or that build here",
		},
	} {
		message, hint := word(c.refused)
		if message != c.message || hint != c.hint {
			t.Errorf("%+v reads\n%q\n%q, want\n%q\n%q", c.refused.Detail, message, hint, c.message, c.hint)
		}
	}
}
