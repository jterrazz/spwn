package domain

import "testing"

// value: 2026-11-30 at noon, UTC, in seconds since 1970, and the seconds of a minute and an hour.
const (
	noon   int64 = 1796040000
	minute int64 = 60
	hour   int64 = 60 * minute
)

// invariant: a server is tried again after 5 s, 10 s, 20 s, 40 s, then every 60 s, never sooner, however often the
// beats come: a beat each second over ten minutes tries it at those waits alone.
func TestBringingAServerBackWaitsLongerEachTryUpToAMinute(t *testing.T) {
	var restarts []Restart
	var tries []int64
	for second := range int64(600) {
		if at := noon + second; Due(restarts, at) {
			restarts = append(restarts, Restart{At: at})
			tries = append(tries, second)
		}
	}
	want := []int64{0, 5, 15, 35, 75, 135, 195}
	for i, at := range want {
		if i >= len(tries) || tries[i] != at {
			t.Fatalf("tried at %v, want it to open with %v", tries, want)
		}
	}
	shortest, longest := tries[1]-tries[0], tries[1]-tries[0]
	for i := 2; i < len(tries); i++ {
		shortest, longest = min(shortest, tries[i]-tries[i-1]), max(longest, tries[i]-tries[i-1])
	}
	if shortest < Waits[0] || longest > Waits[len(Waits)-1] {
		t.Errorf("tries from %d s to %d s apart: the waits are bounded by %d s and %d s", shortest, longest, Waits[0], Waits[len(Waits)-1])
	}
}

// invariant: a loop counts the tries of the ten minutes before, never the ones since the Mac started: five tries in
// the window are a loop, and the same five an hour later are none, and the next try comes at once.
func TestALoopCountsTheRestartsInItsWindowNotSinceBoot(t *testing.T) {
	var restarts []Restart
	for i := range int64(5) {
		restarts = append(restarts, Restart{At: noon + i*minute})
	}
	if at := noon + 5*minute; !Looping(restarts, at) || len(Recent(restarts, at)) != 5 {
		t.Errorf("five tries in ten minutes: looping %v, recent %d", Looping(restarts, at), len(Recent(restarts, at)))
	}
	later := noon + hour
	if Looping(restarts, later) || len(Recent(restarts, later)) != 0 || !Due(restarts, later) {
		t.Errorf("an hour later: looping %v, recent %d, due %v", Looping(restarts, later), len(Recent(restarts, later)), Due(restarts, later))
	}
}

// invariant: the record of a loop holds the tries that made it one, in their order, and no other.
func TestALoopingRecordHoldsTheRestartsThatMadeItALoop(t *testing.T) {
	restarts := []Restart{{At: noon - hour}}
	for i := range int64(5) {
		restarts = append(restarts, Restart{At: noon + i*minute, Started: i%2 == 0})
	}
	recent := Recent(restarts, noon+5*minute)
	if len(recent) != 5 || recent[0] != restarts[1] || recent[4] != restarts[5] {
		t.Errorf("the loop holds %v, want the five of its window", recent)
	}
}

// invariant: the first mark starts the record; up while up and down while down change nothing, and say so.
func TestAMarkThatChangesNothingSaysSo(t *testing.T) {
	marks := []Mark{{At: noon, Up: true}}
	for _, c := range []struct {
		marks   []Mark
		mark    Mark
		changes bool
	}{
		{nil, Mark{At: noon, Up: false}, true},
		{marks, Mark{At: noon + minute, Up: true}, false},
		{marks, Mark{At: noon + minute, Up: false}, true},
		{append(marks, Mark{At: noon + minute}), Mark{At: noon + 2*minute}, false},
	} {
		if got := Changes(c.marks, c.mark); got != c.changes {
			t.Errorf("%v then %v: changes %v, want %v", c.marks, c.mark, got, c.changes)
		}
	}
}

// invariant: the uptime is told over the thirty days before the last beat, from the first mark at the earliest, and
// the record keeps twenty incidents: what went down before the window counts no incident and no time down.
func TestTheRecordKeepsThirtyDaysAndTwentyIncidents(t *testing.T) {
	if MarksKept != 41 {
		t.Errorf("the record keeps %d marks: twenty incidents, each down then up, after the first", MarksKept)
	}
	start := noon - 40*24*hour
	marks := []Mark{{At: start, Up: true}, {At: start + hour, Up: false}, {At: start + 2*hour, Up: true}}
	told, recorded := Told(marks, noon)
	if !recorded || told.Availability != "100.00" || told.Incidents != 0 || told.Since != start {
		t.Errorf("a day down forty days ago: %+v", told)
	}
	if _, recorded := Told(nil, noon); recorded {
		t.Error("a record with no mark told an uptime")
	}
}

// invariant: the availability has two decimals and is never rounded up: a minute down in a day reads 99.93, and one
// second down in thirty days reads 99.99, never 100.00.
func TestAvailabilityHasTwoDecimalsNeverRoundedUp(t *testing.T) {
	day := []Mark{{At: noon - 24*hour, Up: true}, {At: noon - hour, Up: false}, {At: noon - hour + minute, Up: true}}
	if told, _ := Told(day, noon); told.Availability != "99.93" || told.Incidents != 1 {
		t.Errorf("a minute down in a day: %+v", told)
	}
	month := []Mark{{At: noon - 30*24*hour, Up: true}, {At: noon - hour, Up: false}, {At: noon - hour + 1, Up: true}}
	if told, _ := Told(month, noon); told.Availability != "99.99" {
		t.Errorf("a second down in thirty days: %+v", told)
	}
	if told, _ := Told([]Mark{{At: noon, Up: false}}, noon+hour); told.Availability != "0.00" || told.Incidents != 1 {
		t.Errorf("down since the first mark: %+v", told)
	}
}
