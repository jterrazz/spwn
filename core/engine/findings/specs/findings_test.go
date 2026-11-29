package specs_test

import (
	"context"
	"encoding/json"
	"testing"

	"spwn.sh/core/engine/findings"
	"spwn.sh/core/kernel/failure"
)

var stopped = failure.Mode{Code: "disk.stopped", Type: failure.Failed, When: "the machine is stopped", Repair: "start it"}

func checks() []findings.Check {
	disk := func(_ context.Context, machine string) ([]findings.Found, error) {
		if machine == "lab" {
			return nil, stopped.Of(machine)
		}
		return []findings.Found{{Says: machine + " is full", Repair: "free some space"}}, nil
	}
	calm := func(context.Context, string) ([]findings.Found, error) { return nil, nil }
	return []findings.Check{{Name: "disk", Read: disk}, {Name: "calm", Read: calm}}
}

func listed(t *testing.T, given findings.Given) (string, error) {
	t.Helper()
	answer, err := findings.Compose(given).Calls[0].Invoke(context.Background(), json.RawMessage(""), nil)
	if err != nil {
		return "", err
	}
	written, err := json.Marshal(answer)
	if err != nil {
		t.Fatal(err)
	}
	return string(written), nil
}

// invariant: every check is read on every machine that is there, and what needs the owner is one list: what was
// found first, then the checks that could not be read, each a need of its machine; every machine is counted, and the
// count the tree reads is the same.
func TestWhatNeedsTheOwnerIsOneListRankedAndCounted(t *testing.T) {
	given := findings.Given{Checks: checks(), Machines: func(context.Context) ([]string, error) { return []string{"lab", "dev", "idle"}, nil }}
	got, err := listed(t, given)
	want := `{"needs":[` +
		`{"machine":"dev","check":"disk","says":"dev is full","repair":"free some space","unread":false},` +
		`{"machine":"idle","check":"disk","says":"idle is full","repair":"free some space","unread":false},` +
		`{"machine":"lab","check":"disk","says":"this check could not be read: the machine is stopped","repair":"list what needs you again, and report the check if it stays unread","unread":true}],` +
		`"counts":[{"machine":"lab","needs":1},{"machine":"dev","needs":1},{"machine":"idle","needs":1}]}`
	if err != nil || got != want {
		t.Errorf("the needs are\n%s\nwant\n%s\n(%v)", got, want, err)
	}
	if count := findings.Compose(given).Count(context.Background(), "lab"); count != 1 {
		t.Errorf("the count of lab is %d", count)
	}
}

// invariant: with no machine listed, the list fails by its declared code; with no machine given, it lists nothing.
func TestMachinesThatAreNotListedFailTheList(t *testing.T) {
	_, err := listed(t, findings.Given{Checks: checks(), Machines: func(context.Context) ([]string, error) { return nil, stopped.Of("the host") }})
	if err == nil || failure.From(err).Mode.Code != "findings.fleet-unread" {
		t.Errorf("the list with no machine listed: it says %v", err)
	}
	if got, err := listed(t, findings.Given{Checks: checks()}); err != nil || got != `{"needs":[],"counts":[]}` {
		t.Errorf("the list with no machine given: %s (%v)", got, err)
	}
}
