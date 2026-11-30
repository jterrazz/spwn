package domain_test

import (
	"testing"

	"spwn.sh/extensions/awake/internal/domain"
)

// invariant: a term is hours and minutes from 1 minute to 24 hours, answered in minutes; anything else is out of
// bounds.
func TestATermIsHoursAndMinutesFromOneMinuteToADay(t *testing.T) {
	for words, want := range map[string]int{"1m": 1, "30m": 30, "4h": 240, "1h30m": 90, "24h": 1440} {
		if got, err := domain.Term(words); err != nil || got != want {
			t.Errorf("%s: got %d, %v", words, got, err)
		}
	}
	for _, words := range []string{"30s", "25h", "0m", "until 09:00", "", "-1h", "h", "1.5h"} {
		if _, err := domain.Term(words); err != domain.ErrOutOfBounds {
			t.Errorf("%q: got %v, want out of bounds", words, err)
		}
	}
}

// invariant: the source is the first line and the battery its own line; a Mac with none draws from its adapter.
func TestThePowerIsWhatThePowerManagerSaid(t *testing.T) {
	cases := map[string]domain.Power{
		"Now drawing from 'AC Power'\n": {},
		"Now drawing from 'AC Power'\n -InternalBattery-0 (id=4653155)\t85%; charged; 0:00 remaining present: true\n":         {Battery: true, Percent: 85},
		"Now drawing from 'Battery Power'\n -InternalBattery-0 (id=4653155)\t19%; discharging; (no estimate) present: true\n": {Battery: true, Percent: 19, OnBattery: true},
	}
	for output, want := range cases {
		if got, err := domain.Read(output); err != nil || got != want {
			t.Errorf("%q: got %+v, %v", output, got, err)
		}
	}
	for _, output := range []string{"", "pmset: command not found\n", "Now drawing from 'Battery Power'\n"} {
		if _, err := domain.Read(output); err == nil {
			t.Errorf("%q was read as a power", output)
		}
	}
}

// invariant: one rule starts and ends a keep-awake: no battery to stay on, unplugged without asking to stay, and 20 %
// or less on battery.
func TestOneRuleRefusesAStartAndEndsAKeepAwake(t *testing.T) {
	desktop, plugged, unplugged, low := domain.Power{}, domain.Power{Battery: true, Percent: 85}, domain.Power{Battery: true, Percent: 60, OnBattery: true}, domain.Power{Battery: true, Percent: 20, OnBattery: true}
	cases := []struct {
		power   domain.Power
		battery bool
		want    domain.Why
	}{
		{desktop, false, domain.Holds},
		{desktop, true, domain.NoBattery},
		{plugged, false, domain.Holds},
		{unplugged, false, domain.Unplugged},
		{unplugged, true, domain.Holds},
		{low, true, domain.BatteryLow},
		{low, false, domain.Unplugged},
	}
	for _, c := range cases {
		if got := domain.Judge(c.power, c.battery); got != c.want {
			t.Errorf("%+v, battery %t: got %q, want %q", c.power, c.battery, got, c.want)
		}
	}
}
