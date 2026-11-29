package machinefile_test

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
)

func TestADriftCountsWhatMachinesLeftOfASettingAsADifference(t *testing.T) {
	// invariant: every line reads present, and Machines' record still
	// holds values of a setting its definition no longer accounts for: the
	// drift is not "no drift", it counts one extra of the settings.
	p := machinefile.Plan{
		Name:  "m",
		Lines: []machinefile.Line{line("jq", catalog.KindApp, machinefile.Present, machinefile.Keep)},
		Left:  []machinefile.Leftover{{Package: "fmt", Files: []string{"~/.oxfmtrc.json"}, Detail: "left"}},
	}
	d := machinefile.DriftOf(p, nil)
	if d.Differences != 1 {
		t.Fatalf("Differences = %d, want the one setting left", d.Differences)
	}
	got := chapter(t, d, machinefile.ChapterSettings).Differing
	want := machinefile.Differing{Package: "fmt", Condition: machinefile.Extra, Seen: "~/.oxfmtrc.json"}
	if len(got) != 1 || got[0] != want {
		t.Errorf("the settings chapter differs by %+v, want %+v", got, want)
	}
}
