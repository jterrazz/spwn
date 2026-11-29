package settings

import (
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/settings"
)

func TestTheNextStepOfAValueAnotherSettingHoldsIsNeverToChangeAValueOfTheOwners(t *testing.T) {
	yours := "kept: ~/.oxfmtrc.json /tabWidth still yours, not this setting's value, so it does not hold"
	held := "kept: " + settings.HeldBy("~/.oxfmtrc.json /tabWidth", "fmt") + ", not this setting's value, so it does not hold"
	for why, want := range map[string]string{yours: keptHint, held: heldHint} {
		row := Row(settings.Row{Name: "wide", State: settings.StateNotApplied, Why: why}, time.Time{})
		if row.Hint == nil || row.Hint.Text != want {
			t.Errorf("the row of %q hints %+v, want %q", why, row.Hint, want)
		}
	}
}
