package domain_test

import (
	"slices"
	"testing"

	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/findings/internal/domain"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/failure"
)

const here = extension.ThisMac

// invariant: what stops the work ranks first, then what was found, then what could not be read; within each, this
// Mac's before another Mac's, and each keeps the order it was given in: a Mac, then its machines, then the next Mac.
func TestABadNeedRanksFirstThenWhatWasFoundThenWhatCouldNotBeRead(t *testing.T) {
	stopped := failure.Mode{Code: "disk.stopped", Type: failure.Failed, When: "the machine is stopped", Repair: "start it"}
	unread := domain.Unread("lab", "welcomed", stopped.Of("lab"))
	given := []contract.Need{
		{From: here, Machine: "dev", Check: "disk", Tone: domain.Warn},
		unread,
		{From: "Mac mini", Machine: "Mac mini", Tone: domain.Warn},
		{From: "Mac mini", Machine: "mini-dev", Tone: domain.Warn},
		{From: here, Machine: here, Check: "permissions", Tone: domain.Bad},
		{From: "Mac studio", Machine: "Mac studio", Tone: domain.Warn},
		{From: here, Machine: "lab", Check: "disk", Tone: domain.Warn},
		{From: "Mac mini", Machine: "mini-dev", Tone: domain.Bad},
	}
	want := []contract.Need{given[4], given[7], given[0], given[6], given[2], given[3], given[5], unread}
	if got := domain.Ranked(given); !slices.Equal(got, want) {
		t.Errorf("ranked %+v\nwant %+v", got, want)
	}
	if unread.Says != "this check could not be read: the machine is stopped" || !unread.Unread || unread.From != here || unread.Tone != domain.Warn {
		t.Errorf("a check that could not be read is %+v", unread)
	}
}

// invariant: every machine is counted with what this Mac read of it, a needless one too, and a machine another Mac
// reported under the same name is not this Mac's.
func TestEveryMachineIsCountedANeedlessOneToo(t *testing.T) {
	needs := []contract.Need{{From: here, Machine: "dev"}, {From: here, Machine: "dev"}, {From: here, Machine: "lab"}, {From: "mini", Machine: "dev"}}
	want := []contract.Count{{Machine: "dev", Needs: 2}, {Machine: "lab", Needs: 1}, {Machine: "idle", Needs: 0}}
	if got := domain.Counted([]string{"dev", "lab", "idle"}, needs); !slices.Equal(got, want) {
		t.Errorf("counted %+v, want %+v", got, want)
	}
}

// invariant: S0-01's fifth attack: the calls a need may run are a closed list, so a call no one put on it is refused
// even on a need this Mac read, and a need with no call is fixed by hand.
func TestACallOutsideTheClosedListIsRefusedEvenHere(t *testing.T) {
	for _, c := range []struct {
		fix  *contract.Fix
		from string
		want string
	}{
		{&contract.Fix{Call: "permissions.ask"}, here, ""},
		{&contract.Fix{Call: "machines.delete"}, here, "findings.by-hand"},
		{&contract.Fix{Call: "Permissions.Ask"}, here, "findings.by-hand"},
		{nil, here, "findings.by-hand"},
		{&contract.Fix{Call: "permissions.ask"}, "Mac mini", "findings.far"},
		{&contract.Fix{Call: "permissions.ask"}, "", "findings.far"},
	} {
		err := domain.Runnable(contract.Need{From: c.from, Fix: c.fix})
		got := ""
		if err != nil {
			got = string(failure.From(err).Mode.Code)
		}
		if got != c.want {
			t.Errorf("%+v from %q: %q, want %q", c.fix, c.from, got, c.want)
		}
	}
	if !slices.Equal(domain.Fixes, []string{"permissions.ask"}) {
		t.Errorf("the closed list grew: %q", domain.Fixes)
	}
}
