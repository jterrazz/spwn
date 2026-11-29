package domain_test

import (
	"testing"

	"spwn.sh/extensions/activity/internal/domain"
)

func TestBusyIsTheShareOfTheProcessorsTheLoadKeeps(t *testing.T) {
	for _, c := range []struct {
		load, processors string
		busy             int
		refused          bool
	}{
		{"1.00 0.50 0.20 1/100 999\n", "2\n", 50, false},
		{"6.01 4.00 2.00 3/200 4242\n", "4\n", 150, false},
		{"0.00 0.00 0.00 1/1 1\n", "8\n", 0, false},
		{"", "2\n", 0, true},
		{"busy\n", "2\n", 0, true},
		{"1.00\n", "0\n", 0, true},
	} {
		busy, err := domain.Busy(c.load, c.processors)
		if busy != c.busy || (err != nil) != c.refused {
			t.Errorf("load %q on %q processors: got %d, %v", c.load, c.processors, busy, err)
		}
	}
}

func TestASampleIsDueOnceTheLastIsOldEnough(t *testing.T) {
	if domain.Due(100, 159, 60) || !domain.Due(100, 160, 60) || !domain.Due(0, 1000, 60) {
		t.Error("a sample is due from the sixtieth second after the last, and not before")
	}
}

func TestTheSummaryIsTheLastThePeakAndTheMean(t *testing.T) {
	if now, peak, mean := domain.Summary([]int{20, 90, 41}); now != 41 || peak != 90 || mean != 50 {
		t.Errorf("got %d, %d, %d", now, peak, mean)
	}
	if now, peak, mean := domain.Summary(nil); now != 0 || peak != 0 || mean != 0 {
		t.Errorf("with no sample: got %d, %d, %d", now, peak, mean)
	}
}

func TestOverloadedIsThreeSamplesInARowOverTheLimit(t *testing.T) {
	for _, c := range []struct {
		busy       []int
		overloaded bool
	}{
		{[]int{95, 96, 97}, true},
		{[]int{10, 95, 96, 97}, true},
		{[]int{95, 96, 90}, false},
		{[]int{95, 20, 97, 98}, false},
		{[]int{95, 96}, false},
	} {
		if domain.Overloaded(c.busy, 90) != c.overloaded {
			t.Errorf("%v over 90: want %v", c.busy, c.overloaded)
		}
	}
}
