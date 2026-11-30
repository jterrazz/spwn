package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/extensions/servers"
)

var noon = time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)

// value: one beat of the engine on the machine at a time: the job of the extension, run as the engine runs it.
func beat(machine *extensiontest.Machine, at time.Time) error {
	return servers.Extension().Jobs[0].Run(context.Background(), machine, at)
}

// value: what the check of the extension finds on the machine.
func findings(t *testing.T, machine *extensiontest.Machine) string {
	t.Helper()
	found, err := servers.Extension().Checks[0].Read(context.Background(), machine)
	if err != nil {
		t.Fatal(err)
	}
	said := make([]string, len(found))
	for i, one := range found {
		said[i] = one.Says
	}
	return strings.Join(said, "; ")
}

func enabled(t *testing.T) *extensiontest.Machine {
	t.Helper()
	machine := web()
	if exit, _, refused := machine.Command("servers", "enable", "--on", "web", "--check", "http://127.0.0.1:50080/health", "--confirm", "web"); exit != 0 {
		t.Fatalf("enable: %s", refused)
	}
	return machine
}

func starts(machine *extensiontest.Machine) int {
	return len(slices.DeleteFunc(slices.Clone(machine.Ran), func(ran string) bool { return ran != "start" }))
}

// invariant: a machine that is no server is never read nor started by a beat, stopped or not.
func TestABeatLeavesAMachineThatIsNoServer(t *testing.T) {
	machine := web().Stop()
	if err := beat(machine, noon); err != nil || len(machine.Ran) != 0 {
		t.Errorf("a beat on no server: %v, ran %q", err, machine.Ran)
	}
}

// invariant: a server that stopped is started again at the next beat, and is up at the beat after; a server that
// runs is never started.
func TestAServerThatStopsIsBroughtBack(t *testing.T) {
	machine := enabled(t)
	if err := beat(machine, noon); err != nil || starts(machine) != 0 {
		t.Fatalf("a server that runs: %v, started %d times", err, starts(machine))
	}
	machine.Stop()
	if err := beat(machine, noon.Add(30*time.Second)); err != nil || starts(machine) != 1 {
		t.Fatalf("a server that stopped: %v, started %d times", err, starts(machine))
	}
	if err := beat(machine, noon.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	_, answered, _ := machine.Command("servers", "list", "--on", "web")
	if !strings.Contains(answered, `"up":true,"health":"answers","restarts":1,"looping":false,"since":"2026-11-30T12:00:00Z","availability":"50.00","incidents":1`) {
		t.Errorf("brought back, the list says %s", answered)
	}
}

// invariant: a server that cannot be started is tried again only after its waits, never at every beat, and five
// tries in ten minutes are a loop, which the check finds; a server brought back within its waits is no finding.
func TestBringingAServerBackNeverLoopsFasterThanItsWaits(t *testing.T) {
	machine := enabled(t).Stop().StartFails(errors.New("the disk is gone"))
	var meanwhile string
	for second := range 120 {
		_ = beat(machine, noon.Add(time.Duration(second)*time.Second))
		if second == 20 {
			meanwhile = findings(t, machine)
		}
	}
	if meanwhile != "" {
		t.Errorf("a server being brought back is a finding: %s", meanwhile)
	}
	if got := starts(machine); got != 5 {
		t.Errorf("a beat a second for two minutes tried %d starts, want 5: at 0, 5, 15, 35 and 75 s", got)
	}
	if found := findings(t, machine); !strings.HasPrefix(found, "web keeps stopping: Spwn tried to bring it back 5 times in 10 min") {
		t.Errorf("a loop: the check finds %q", found)
	}
	if _, answered, _ := machine.Command("servers", "list", "--on", "web"); !strings.Contains(answered, `"restarts":5,"looping":true`) {
		t.Errorf("a loop: the list says %s", answered)
	}
}

// invariant: the uptime of a server starts at the first beat that reads it and is empty before; a beat that changes
// nothing writes no mark.
func TestTheUptimeStartsAtTheFirstBeat(t *testing.T) {
	machine := enabled(t)
	if _, answered, _ := machine.Command("servers", "list", "--on", "web"); !strings.Contains(answered, unread) {
		t.Errorf("before a beat: %s", answered)
	}
	failed := errors.Join(beat(machine, noon), beat(machine, noon.Add(time.Minute)), beat(machine, noon.Add(2*time.Minute)))
	if failed != nil {
		t.Fatal(failed)
	}
	_, answered, _ := machine.Command("servers", "list", "--on", "web")
	if !strings.Contains(answered, `"since":"2026-11-30T12:00:00Z","availability":"100.00","incidents":0`) {
		t.Errorf("after three beats up: %s", answered)
	}
	marks, _ := machine.History(context.Background(), "uptime")
	if len(marks) != 1 {
		t.Errorf("three beats up wrote %d marks, want the first alone", len(marks))
	}
}

// invariant: the check the file the machine follows says as `server-check:` wins over the one kept, and an enable
// that gives a check there is refused, changing nothing; the key refuses a check that is none at its plan.
func TestTheCheckTheFileSaysWins(t *testing.T) {
	machine := enabled(t).Wants("Machinefile", "server-check", `"db.invalid:5432"`)
	if _, answered, _ := machine.Command("servers", "list", "--on", "web"); !strings.Contains(answered, `"check":"db.invalid:5432","up":true,"health":"silent"`) {
		t.Errorf("the file says a check: %s", answered)
	}
	if exit, _, refused := machine.Command("servers", "enable", "--on", "web", "--check", "web:80", "--confirm", "web"); exit != 2 || refused != "servers.declared: Machinefile: server-check: db.invalid:5432" {
		t.Errorf("a check the file says: exit %d, refused %q", exit, refused)
	}
	key := servers.Extension().Keys[0]
	if steps, err := key.Plan(context.Background(), machine, json.RawMessage(`"web:80"`)); err != nil || len(steps) != 0 {
		t.Errorf("a check: %v, %v", steps, err)
	}
	if _, err := key.Plan(context.Background(), machine, json.RawMessage(`"-e:80"`)); err == nil || !strings.HasPrefix(err.Error(), "servers.bad-check") {
		t.Errorf("a check that is none: %v", err)
	}
}

// invariant: `--all-machines` answers the servers of every machine, joined in one list.
func TestEveryMachineIsListedAtOnce(t *testing.T) {
	machine := enabled(t)
	exit, answered, refused := machine.Command("servers", "list", "--all-machines")
	if exit != 0 || !strings.HasPrefix(answered, `{"servers":[{"machine":"web","server":true,`) {
		t.Errorf("exit %d, answered %s, refused %q", exit, answered, refused)
	}
}
