package domain_test

import (
	"slices"
	"testing"

	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/findings/internal/domain"
	"spwn.sh/core/kernel/failure"
)

func TestWhatWasFoundRanksBeforeACheckThatCouldNotBeRead(t *testing.T) {
	stopped := failure.Mode{Code: "disk.stopped", Type: failure.Failed, When: "the machine is stopped", Repair: "start it"}
	unread := domain.Unread("lab", "welcomed", stopped.Of("lab"))
	found := []contract.Need{
		{Machine: "dev", Check: "disk", Says: "dev is full"},
		unread,
		{Machine: "lab", Check: "disk", Says: "lab is full"},
	}
	want := []contract.Need{found[0], found[2], unread}
	if got := domain.Ranked(found); !slices.Equal(got, want) {
		t.Errorf("ranked %+v\nwant %+v", got, want)
	}
	if unread.Says != "this check could not be read: the machine is stopped" || !unread.Unread {
		t.Errorf("a check that could not be read is %+v", unread)
	}
}

func TestEveryMachineIsCountedANeedlessOneToo(t *testing.T) {
	needs := []contract.Need{{Machine: "dev"}, {Machine: "dev"}, {Machine: "lab"}}
	want := []contract.Count{{Machine: "dev", Needs: 2}, {Machine: "lab", Needs: 1}, {Machine: "idle", Needs: 0}}
	if got := domain.Counted([]string{"dev", "lab", "idle"}, needs); !slices.Equal(got, want) {
		t.Errorf("counted %+v, want %+v", got, want)
	}
}
