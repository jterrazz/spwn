package domain_test

import (
	"testing"

	"spwn.sh/extensions/awake/internal/domain"
)

// invariant: a term is hours and minutes from 1 minute to 24 hours, or an hour of the Mac's day; anything else is out
// of bounds before the clock is read.
func TestATermIsHoursAndMinutesFromOneMinuteToADayOrAnHour(t *testing.T) {
	for words, want := range map[string]int{"1m": 60, "30m": 1800, "4h": 14400, "1h30m": 5400, "24h": 86400} {
		if got, err := domain.Ask(words); err != nil || got != (domain.Asked{Seconds: want}) {
			t.Errorf("%s: got %+v, %v", words, got, err)
		}
	}
	if got, err := domain.Ask("until 9:05"); err != nil || got != (domain.Asked{Until: true, Hour: 9, Minute: 5}) {
		t.Errorf("until 9:05: got %+v, %v", got, err)
	}
	for _, words := range []string{"30s", "25h", "0m", "until 24:00", "until 18", "until 18:60", "18:00", "", "-1h", "h", "1.5h"} {
		if _, err := domain.Ask(words); err != domain.ErrOutOfBounds {
			t.Errorf("%q: got %v, want out of bounds", words, err)
		}
	}
}

// invariant: an hour ends at its next coming on the Mac's own day: later the same day, or the next once it has passed
// or is now; one less than a minute away is out of bounds.
func TestAnHourEndsAtItsNextComingOnTheMacsClock(t *testing.T) {
	now := 15*3600 + 2*60 + 30
	for words, want := range map[string]int{
		"until 18:00": 2*3600 + 57*60 + 30,
		"until 15:00": 23*3600 + 57*60 + 30,
		"until 15:04": 90,
		"until 0:00":  8*3600 + 57*60 + 30,
	} {
		asked, _ := domain.Ask(words)
		if got, err := asked.Term(now); err != nil || got != want {
			t.Errorf("%s at 15:02:30: got %d, %v, want %d", words, got, err, want)
		}
	}
	asked, _ := domain.Ask("until 15:03")
	if _, err := asked.Term(now); err != domain.ErrOutOfBounds {
		t.Errorf("thirty seconds away: got %v, want out of bounds", err)
	}
	if got, err := asked.Term(15*3600 + 3*60); err != nil || got != 86400 {
		t.Errorf("the hour that is now: got %d, %v, want a whole day", got, err)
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
