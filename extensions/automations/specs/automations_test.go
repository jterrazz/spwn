package specs_test

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/automations"
	"spwn.sh/extensions/automations/contract"
	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/program"
)

// value: a Mac whose job manager holds, for its user, a job that failed its last run, Spwn's own running, and one of
// the user's that waits; the file of the last laid where the user's jobs are.
func mac() systems.System {
	system := systems.MacOS()
	system.Ground.Jobs = map[string]program.Job{
		"com.example.sync":   {Exit: 78},
		"sh.spwn.next":       {PID: 812},
		"com.example.backup": {},
	}
	system.Ground.Files[system.Ground.Home+"/Library/LaunchAgents/com.example.backup.plist"] = "<plist/>"
	return system
}

func on(system systems.System) *extensiontest.Machine {
	return extensiontest.NewMachine("mac", automations.Extension()).On(system)
}

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, automations.Extension())
}

// invariant: the list is the jobs the job manager holds for the machine's user, read by `launchctl list` alone:
// failing first, then Spwn's own, then the rest, each with how it runs now and how its last run ended.
func TestTheListSaysTheJobsFailingFirstThenSpwnsOwn(t *testing.T) {
	machine := on(mac())
	exit, answered, refused := machine.Command("automations", "list", "mac")
	want := `{"machine":"mac","automations":[{"label":"com.example.sync","group":"failing","run":"waiting","pid":0,"exit":78},{"label":"sh.spwn.next","group":"spwn","run":"running","pid":812,"exit":0},{"label":"com.example.backup","group":"other","run":"waiting","pid":0,"exit":0}]}` + "\n"
	if exit != 0 || answered != want || refused != "" {
		t.Errorf("exit %d\n answered %q\n     want %q\n refused %q", exit, answered, want, refused)
	}
	if !slices.Equal(machine.Ran, []string{"launchctl list"}) {
		t.Errorf("ran %q", machine.Ran)
	}
}

// invariant: a machine whose shell has no `launchctl` has no job manager of a Mac, and is refused.
func TestAMachineWithNoJobManagerIsRefused(t *testing.T) {
	machine := extensiontest.NewMachine("box", automations.Extension())
	if exit, _, refused := machine.Command("automations", "list", "box"); exit != 2 || refused != "automations.no-job-manager: box" {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
}

// invariant: a job of the machine's user, confirmed, is taken out of the user's own domain, then its file is deleted
// from the user's `Library/LaunchAgents`; the list no longer says it.
func TestARemovalConfirmedTakesTheJobOutAndDeletesItsFile(t *testing.T) {
	machine := on(mac())
	exit, answered, refused := machine.Command("automations", "remove", "mac", "com.example.backup", "--yes")
	if want := `{"machine":"mac","label":"com.example.backup"}` + "\n"; exit != 0 || answered != want || refused != "" {
		t.Fatalf("exit %d\n answered %q\n refused %q", exit, answered, refused)
	}
	want := []string{"launchctl list", "id -u", "launchctl bootout gui/501/com.example.backup", "rm -f Library/LaunchAgents/com.example.backup.plist"}
	if !slices.Equal(machine.Ran, want) {
		t.Errorf("ran %q\nwant %q", machine.Ran, want)
	}
	if _, answered, _ := machine.Command("automations", "list", "mac"); strings.Contains(answered, "com.example.backup") {
		t.Errorf("the job is still listed: %s", answered)
	}
}

// invariant: the file of a job is named from the home and never climbs out of `Library/LaunchAgents`: a listed label
// that would make its path climb is refused after the one read, and nothing is taken out or deleted.
func TestALabelThatWouldClimbDeletesNothing(t *testing.T) {
	system := mac()
	system.Ground.Jobs["../../.zshrc"] = program.Job{}
	machine := on(system)
	exit, _, refused := machine.Command("automations", "remove", "mac", "../../.zshrc", "--yes")
	if exit == 0 || !strings.HasPrefix(refused, "automations.not-removed: mac") {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if !slices.Equal(machine.Ran, []string{"launchctl list"}) {
		t.Errorf("ran %q", machine.Ran)
	}
}

// invariant: an automation never runs a call that destroys without the owner's confirmation: a removal asked with no
// yes is refused before anything runs on the machine.
func TestARemovalWithNoConfirmationRunsNothing(t *testing.T) {
	machine := on(mac())
	exit, answered, refused := machine.Command("automations", "remove", "mac", "com.example.backup")
	if exit == 0 || answered != "" || !strings.HasPrefix(refused, "confirmation.needed: ") {
		t.Errorf("exit %d\n answered %q\n refused %q", exit, answered, refused)
	}
	if len(machine.Ran) != 0 {
		t.Errorf("an unconfirmed removal ran %q", machine.Ran)
	}
}

// invariant: an automation never reaches root: a job the user's domain does not hold, a job of the whole system among
// them, is refused with the line its administrator types, after one read and no run of sudo; and the extension
// declares no grant of root, so its handle refuses any admin step before a port is asked.
func TestAnAutomationNeverReachesRoot(t *testing.T) {
	machine := on(mac())
	exit, _, refused := machine.Command("automations", "remove", "mac", "com.apple.system-wide", "--yes")
	if exit != 2 || refused != "automations.not-yours: mac: com.apple.system-wide" {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if !strings.Contains(contract.NotYours.Repair, "run it yourself in a terminal: `sudo launchctl bootout system/<label>`") {
		t.Errorf("the refusal does not name the command to type: %q", contract.NotYours.Repair)
	}
	if !slices.Equal(machine.Ran, []string{"launchctl list"}) {
		t.Errorf("ran %q", machine.Ran)
	}
	step := extension.Step{Does: "take a job of the system out", Run: []string{"launchctl", "bootout", "system/com.apple.system-wide"}, Root: true}
	if _, err := machine.Root(context.Background(), []extension.Step{step}); err == nil || err.Error() != "extension.not-granted: automations: run-as-root" {
		t.Errorf("a reach of root: %v", err)
	}
}

// invariant: Spwn's own job is refused before anything runs: Spwn starts and ends it itself.
func TestSpwnsOwnJobIsNeverRemovedFromHere(t *testing.T) {
	machine := on(mac())
	if exit, _, refused := machine.Command("automations", "remove", "mac", "sh.spwn.next", "--yes"); exit != 2 || refused != "automations.spwns-own: sh.spwn.next" || len(machine.Ran) != 0 {
		t.Errorf("exit %d, refused %q, ran %q", exit, refused, machine.Ran)
	}
}

// invariant: the page is one table of the machine's jobs in the order listed, and offers removal, asking yes, for every
// job but Spwn's own.
func TestThePageOffersRemovalForEveryJobButSpwnsOwn(t *testing.T) {
	machine := on(mac())
	_, answered, _ := machine.Command("automations", "list", "mac")
	document, err := automations.Extension().Pages[0].Blocks(json.RawMessage(answered))
	if err != nil {
		t.Fatal(err)
	}
	drawn, _ := json.Marshal(document)
	if removals := strings.Count(string(drawn), `"call":"automations.remove"`); removals != 2 {
		t.Errorf("%d removals offered, want 2: %s", removals, drawn)
	}
	if strings.Contains(string(drawn), `"label":"sh.spwn.next"}`) || !strings.Contains(string(drawn), `"kind":"yes"`) {
		t.Errorf("the page: %s", drawn)
	}
}
