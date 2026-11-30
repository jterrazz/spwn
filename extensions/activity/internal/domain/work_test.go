package domain_test

import (
	"strings"
	"testing"

	"spwn.sh/extensions/activity/internal/domain"
	"spwn.sh/specs/systems"
)

// value: what a program prints on a fresh machine of the system, as its model answers it.
func said(t *testing.T, system systems.System, argv string) string {
	t.Helper()
	answer, err := system.Boot(nil).Run(strings.Fields(argv), "")
	if err != nil || answer.Exit != 0 {
		t.Fatalf("%s on %s: %+v, %v", argv, system.Name, answer, err)
	}
	return answer.Stdout
}

func TestTheLoadIsTheFirstAverageBareOrBetweenBraces(t *testing.T) {
	for _, c := range []struct {
		system systems.System
		argv   string
		load   float64
	}{
		{systems.Ubuntu(), "cat /proc/loadavg", 0.52},
		{systems.MacOS(), "sysctl -n vm.loadavg", 1.62},
	} {
		if load, err := domain.Load(said(t, c.system, c.argv)); err != nil || load != c.load {
			t.Errorf("%s: got %v, %v", c.argv, load, err)
		}
	}
	for _, refused := range []string{"", "busy", "-1.00 0.00 0.00", "{ }"} {
		if _, err := domain.Load(refused); err == nil {
			t.Errorf("%q was read as a load", refused)
		}
	}
}

func TestTheProcessorsAreOneWholeNumberOfAtLeastOne(t *testing.T) {
	if count, err := domain.Processors(said(t, systems.Ubuntu(), "nproc")); err != nil || count != 2 {
		t.Errorf("nproc: got %d, %v", count, err)
	}
	if count, err := domain.Processors(said(t, systems.MacOS(), "sysctl -n hw.ncpu")); err != nil || count != 8 {
		t.Errorf("hw.ncpu: got %d, %v", count, err)
	}
	for _, refused := range []string{"", "0", "two"} {
		if _, err := domain.Processors(refused); err == nil {
			t.Errorf("%q was read as processors", refused)
		}
	}
}

func TestBusyIsTheShareOfTheProcessorsTheLoadKeeps(t *testing.T) {
	for _, c := range []struct {
		load       float64
		processors int
		busy       int
	}{{1, 2, 50}, {6.01, 4, 150}, {0, 8, 0}, {0.52, 2, 26}} {
		if busy := domain.Busy(c.load, c.processors); busy != c.busy {
			t.Errorf("a load of %v on %d processors: got %d, want %d", c.load, c.processors, busy, c.busy)
		}
	}
}

func TestTheMemoryOfLinuxIsAllOfItLessWhatTheSystemCouldHand(t *testing.T) {
	size, err := domain.Meminfo(said(t, systems.Ubuntu(), "cat /proc/meminfo"))
	if want := (domain.Size{Used: (4021804 - 3145728) * 1024, Total: 4021804 * 1024}); err != nil || size != want {
		t.Errorf("got %+v, %v, want %+v", size, err, want)
	}
	for _, refused := range []string{"", "MemTotal: 0 kB\nMemAvailable: 0 kB\n", "MemTotal: 10 kB\n", "MemTotal: 10 kB\nMemAvailable: 20 kB\n"} {
		if _, err := domain.Meminfo(refused); err == nil {
			t.Errorf("%q was read as a memory", refused)
		}
	}
}

func TestTheMemoryOfAMacIsWhatProgramsHoldLessThePurgeableWithTheWiredAndTheCompressed(t *testing.T) {
	mac := systems.MacOS()
	size, err := domain.Pages(said(t, mac, "vm_stat"), said(t, mac, "sysctl -n hw.memsize"))
	memory := mac.Ground.Hardware.Memory
	if want := (domain.Size{Used: memory.Total - memory.Available, Total: memory.Total}); err != nil || size != want {
		t.Errorf("got %+v, %v, want %+v", size, err, want)
	}
	if _, err := domain.Pages(said(t, mac, "vm_stat"), "0"); err == nil {
		t.Error("a Mac with no memory was read")
	}
	if _, err := domain.Pages("Pages free: 1.\n", said(t, mac, "sysctl -n hw.memsize")); err == nil {
		t.Error("pages with no page size were read")
	}
	head, _, _ := strings.Cut(said(t, mac, "vm_stat"), "Anonymous pages:")
	if _, err := domain.Pages(head, said(t, mac, "sysctl -n hw.memsize")); err == nil {
		t.Error("pages without the anonymous count were read")
	}
}

func TestTheDiskIsTheSizeAndTheUseOfTheLastLine(t *testing.T) {
	for _, system := range systems.All() {
		size, err := domain.Disk(said(t, system, "df -Pk /"))
		if want := (domain.Size{Used: 4862140 * 1024, Total: 30298176 * 1024}); err != nil || size != want {
			t.Errorf("%s: got %+v, %v, want %+v", system.Name, size, err, want)
		}
	}
	for _, refused := range []string{"", "/dev/root 10 5 5 50% /", "Filesystem\n/dev/root 0 0 0 0% /", "Filesystem\n/dev/root 10 20 0 100% /"} {
		if _, err := domain.Disk(refused); err == nil {
			t.Errorf("%q was read as a disk", refused)
		}
	}
}

func TestASampleIsDueOnceTheLastIsOldEnough(t *testing.T) {
	if domain.Due(100, 159, 60) || !domain.Due(100, 160, 60) || !domain.Due(0, 1000, 60) {
		t.Error("a sample is due from the sixtieth second after the last, and not before")
	}
}

func TestASpanCountsBackFromTheNewestSample(t *testing.T) {
	if !domain.Within(1000, 1000, 360) || !domain.Within(641, 1000, 360) || domain.Within(640, 1000, 360) {
		t.Error("six minutes back from the newest holds what is younger than six minutes, the newest included")
	}
}

func TestTheSummaryIsThePeakAndTheMeanAndNothingWithoutASample(t *testing.T) {
	if peak, mean, read := domain.Summary([]int{20, 90, 41}); !read || peak != 90 || mean != 50 {
		t.Errorf("got %d, %d, %v", peak, mean, read)
	}
	if _, _, read := domain.Summary(nil); read {
		t.Error("with no sample, a peak and a mean were said")
	}
}

func TestOverloadedIsThreeSamplesReadInARowOverTheLimit(t *testing.T) {
	at := func(percent int) *int { return &percent }
	for _, c := range []struct {
		busy       []*int
		overloaded bool
	}{
		{[]*int{at(95), at(96), at(97)}, true},
		{[]*int{at(10), at(95), at(96), at(97)}, true},
		{[]*int{at(95), at(96), at(90)}, false},
		{[]*int{at(95), at(20), at(97), at(98)}, false},
		{[]*int{at(95), at(96)}, false},
		{[]*int{at(95), nil, at(97), at(98)}, false},
		{[]*int{at(95), at(96), nil}, false},
	} {
		if domain.Overloaded(c.busy, 90) != c.overloaded {
			t.Errorf("%v over 90: want %v", c.busy, c.overloaded)
		}
	}
}
