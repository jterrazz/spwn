package calls

import (
	"maps"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
	"github.com/jterrazz/studio-station/apps/engine/settings"
)

func TestAPlanHandsTheSettingsReadTheValuesItsFileGives(t *testing.T) {
	steps := []machinefile.Step{
		{Package: "tool", Kind: catalog.KindApp, Values: map[string]catalog.OptionValue{"channel": "stable"}},
		{Package: "who", Kind: catalog.KindSetting, Values: map[string]catalog.OptionValue{"name": "Jane Doe", "email": "jane@example.com"}},
		{Package: "login", Kind: catalog.KindSetting, Values: map[string]catalog.OptionValue{"user": "kiosk", "password": "vault:agent-password"}},
		{Package: "quiet", Kind: catalog.KindSetting},
	}
	got := settingValues(steps)
	if len(got) != 1 || !maps.Equal(got["who"], map[string]string{"name": "Jane Doe", "email": "jane@example.com"}) {
		t.Fatalf("handed %v; want who's values alone: no app's, none of a setting that names the vault, none where none is given", got)
	}
	if settingValues(steps[3:]) != nil {
		t.Fatal("a plan that gives no value hands the read a map; want none, the read every other caller makes")
	}
}

func TestASettingHoldingOtherValuesThanTheOnesGivenIsNeverKept(t *testing.T) {
	// invariant: the row a read against the values given answers is the
	// line's action: left with its sentence where a value is the owner's,
	// set where apply would write them, keep only where the machine holds
	// them.
	step := machinefile.Step{Package: "who", Kind: catalog.KindSetting, Phase: catalog.PhaseApply}
	applied := settings.Row{Name: "who", State: settings.StateApplied}
	left := "the value there is yours: it is left as it is"
	for name, c := range map[string]struct {
		given settings.Given
		want  machinefile.Action
	}{
		"the machine holds them":        {settings.Given{Held: true}, machinefile.Keep},
		"a value of the owner's":        {settings.Given{Left: left}, machinefile.Leave},
		"values Machines wrote earlier": {settings.Given{}, machinefile.Set},
	} {
		seen := SettingSeen(settings.JudgeGiven(applied, c.given))
		r := machinefile.Resolved{Name: "t", Steps: []machinefile.Step{step}}
		p := machinefile.Judge(r, catalog.Catalog{}, map[string]machinefile.Seen{step.Package: seen}, nil, false, "")
		if got := p.Lines[0].Action; got != c.want {
			t.Errorf("%s: the plan says %s, want %s", name, got, c.want)
		}
		if c.given.Left != "" && p.Lines[0].Seen.Detail != left {
			t.Errorf("%s: the line says %q, want the sentence of what apply leaves", name, p.Lines[0].Seen.Detail)
		}
	}
}
