package specs_test

import (
	"context"
	"encoding/json"
	"maps"
	"os"
	"path/filepath"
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

// value: a job's file, which runs that program.
func plist(program string) string {
	return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>job</string><key>ProgramArguments</key><array><string>` + program + `</string><string>--now</string></array></dict></plist>
`
}

// value: the program the user's backup runs, which is installed.
const backup = "/usr/local/bin/backup"

// value: a Mac whose job manager holds, for its user, a job that failed its last run, Spwn's own running, one of an
// app Spwn knows, one of the user's that waits, and one whose program is gone; the files of the last two laid in the
// user's `~/Library/LaunchAgents` of a real home, below root, beside the folder of every user's jobs.
type ground struct {
	system systems.System
	root   string
	home   string
}

func mac(t *testing.T) ground {
	t.Helper()
	system := systems.MacOS()
	system.Ground.Jobs = map[string]program.Job{
		"com.example.sync":          {Exit: 78},
		"sh.spwn.next":              {PID: 812},
		"com.google.keystone.agent": {},
		"com.example.backup":        {},
		"com.example.gone":          {},
	}
	root := t.TempDir()
	g := ground{system: system, root: root, home: filepath.Join(root, "Users", "owner")}
	g.lay(t, filepath.Join(g.home, "Library", "LaunchAgents", "com.example.backup.plist"), plist(backup))
	g.lay(t, filepath.Join(g.home, "Library", "LaunchAgents", "com.example.gone.plist"), plist("/Applications/Gone.app/Contents/MacOS/gone"))
	return g
}

func (g ground) lay(t *testing.T, file, data string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(file, []byte(data), 0o644); err != nil {
		t.Fatal(err)
	}
}

func (g ground) on() *extensiontest.Machine {
	return extensiontest.NewMachine("mac", automations.Extension()).On(g.system).Homed(g.home, backup)
}

// value: what ran on the machine, the reads of the door aside.
func runs(machine *extensiontest.Machine) []string {
	return slices.DeleteFunc(slices.Clone(machine.Ran), func(ran string) bool { return strings.HasPrefix(ran, "read: ") })
}

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, automations.Extension())
}

// invariant: the list is the jobs the job manager holds for the machine's user, read by `launchctl list` alone, each
// file of the user's read through the door: failing first, then the orphans, whose program is not installed, said
// whole; Spwn's own, the known apps' and the unknown folded to their count.
func TestTheListSaysTheFailingAndTheOrphansAndFoldsTheRest(t *testing.T) {
	machine := mac(t).on()
	exit, answered, refused := machine.Command("automations", "list", "--on", "mac")
	want := `{"machine":"mac","automations":[{"label":"com.example.sync","group":"failing","app":"","run":"waiting","pid":0,"exit":78},{"label":"com.example.gone","group":"orphan","app":"","run":"waiting","pid":0,"exit":0}],"folded":[{"group":"spwn","jobs":1},{"group":"known","jobs":1},{"group":"unknown","jobs":1}]}` + "\n"
	if exit != 0 || answered != want || refused != "" {
		t.Errorf("exit %d\n answered %q\n     want %q\n refused %q", exit, answered, want, refused)
	}
	if !slices.Equal(runs(machine), []string{"launchctl list"}) {
		t.Errorf("ran %q", machine.Ran)
	}
}

// invariant: `--all` unfolds every group: failing, orphans, Spwn's own, the known apps' with their app, the unknown,
// each group by label.
func TestAllUnfoldsEveryGroup(t *testing.T) {
	machine := mac(t).on()
	exit, answered, refused := machine.Command("automations", "list", "--on", "mac", "--all")
	want := `{"machine":"mac","automations":[{"label":"com.example.sync","group":"failing","app":"","run":"waiting","pid":0,"exit":78},{"label":"com.example.gone","group":"orphan","app":"","run":"waiting","pid":0,"exit":0},{"label":"sh.spwn.next","group":"spwn","app":"","run":"running","pid":812,"exit":0},{"label":"com.google.keystone.agent","group":"known","app":"Google Updater","run":"waiting","pid":0,"exit":0},{"label":"com.example.backup","group":"unknown","app":"","run":"waiting","pid":0,"exit":0}],"folded":[]}` + "\n"
	if exit != 0 || answered != want || refused != "" {
		t.Errorf("exit %d\n answered %q\n     want %q\n refused %q", exit, answered, want, refused)
	}
}

// invariant: a row's Remove is made on its job: the label is what the act is made on, its target, which the engine
// places in the input the call is made on and holds the label typed against; the machine is an argument beside it.
func TestARowsRemoveIsMadeOnItsJob(t *testing.T) {
	answer := json.RawMessage(`{"machine":"mac","automations":[{"label":"com.example.sync","group":"failing","app":"","run":"waiting","pid":0,"exit":78}],"folded":[]}`)
	document, err := automations.Extension().Pages[0].Blocks(answer)
	if err != nil {
		t.Fatal(err)
	}
	var made []extension.Ask
	for _, block := range document.Blocks {
		if table, ok := block.(extension.Table); ok {
			for _, row := range table.Rows {
				for _, cell := range row {
					if pressed, ok := cell.(extension.Pressed); ok {
						if ask, ok := pressed.Action.(extension.Ask); ok && ask.Call == contract.Remove.Name {
							made = append(made, ask)
						}
					}
				}
			}
		}
	}
	if len(made) != 1 || made[0].Target != "com.example.sync" || !maps.Equal(made[0].Arguments, map[string]string{"machine": "mac"}) {
		t.Errorf("the removes the page offers: %+v", made)
	}
}

// invariant: a machine whose shell has no `launchctl` has no job manager of a Mac, and is refused.
func TestAMachineWithNoJobManagerIsRefused(t *testing.T) {
	machine := extensiontest.NewMachine("box", automations.Extension())
	if exit, _, refused := machine.Command("automations", "list", "--on", "box"); exit != 2 || refused != "automations.no-job-manager: box" {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
}

// invariant: a job of the machine's user, its label typed again, is taken out of the user's own domain, then its file
// is removed through the door from the user's `~/Library/LaunchAgents`; the list no longer says it.
func TestARemovalConfirmedByItsLabelTakesTheJobOutAndDeletesItsFile(t *testing.T) {
	g := mac(t)
	machine := g.on()
	exit, answered, refused := machine.Command("automations", "remove", "--on", "mac", "com.example.backup", "--confirm", "com.example.backup")
	if want := `{"machine":"mac","label":"com.example.backup"}` + "\n"; exit != 0 || answered != want || refused != "" {
		t.Fatalf("exit %d\n answered %q\n refused %q", exit, answered, refused)
	}
	want := []string{"launchctl list", "id -u", "launchctl bootout gui/501/com.example.backup", "remove: Library/LaunchAgents/com.example.backup.plist"}
	if !slices.Equal(runs(machine), want) {
		t.Errorf("ran %q\nwant %q", machine.Ran, want)
	}
	if _, err := os.Lstat(filepath.Join(g.home, "Library", "LaunchAgents", "com.example.backup.plist")); !os.IsNotExist(err) {
		t.Errorf("the file is still there: %v", err)
	}
	if _, answered, _ := machine.Command("automations", "list", "--on", "mac", "--all"); strings.Contains(answered, "com.example.backup") {
		t.Errorf("the job is still listed: %s", answered)
	}
}

// invariant: a removal asks the label typed again, as every delete does: `--yes` alone is refused as a wrong use,
// and nothing runs on the machine.
func TestYesAloneRemovesNothing(t *testing.T) {
	g := mac(t)
	machine := g.on()
	exit, answered, refused := machine.Command("automations", "remove", "--on", "mac", "com.example.backup", "--yes")
	if exit == 0 || answered != "" || refused == "" {
		t.Errorf("exit %d\n answered %q\n refused %q", exit, answered, refused)
	}
	if len(machine.Ran) != 0 {
		t.Errorf("a removal said yes alone ran %q", machine.Ran)
	}
	if _, err := os.Lstat(filepath.Join(g.home, "Library", "LaunchAgents", "com.example.backup.plist")); err != nil {
		t.Errorf("the file is gone: %v", err)
	}
	if exit, _, refused := machine.Command("automations", "remove", "--on", "mac", "com.example.backup", "--confirm", "com.example.sync"); exit == 0 || !strings.HasPrefix(refused, "confirmation.mismatch: ") || len(machine.Ran) != 0 {
		t.Errorf("another label typed: exit %d, refused %q, ran %q", exit, refused, machine.Ran)
	}
}

// invariant: an automation never runs a call that destroys without the owner's word: a removal asked with no label
// typed again is refused before anything runs on the machine.
func TestARemovalWithNoConfirmationRunsNothing(t *testing.T) {
	machine := mac(t).on()
	exit, answered, refused := machine.Command("automations", "remove", "--on", "mac", "com.example.backup")
	if exit == 0 || answered != "" || !strings.HasPrefix(refused, "confirmation.name-needed: ") {
		t.Errorf("exit %d\n answered %q\n refused %q", exit, answered, refused)
	}
	if len(machine.Ran) != 0 {
		t.Errorf("an unconfirmed removal ran %q", machine.Ran)
	}
}

// invariant: a file that is no plain file of one name right in the user's `~/Library/LaunchAgents` is refused after
// the read of the door, with the lines to type, before anything is stopped or deleted: a job every user's domain
// holds from `/Library/LaunchAgents`, which stays as it is and still listed; a folder of the user's jobs that is a
// link to another; and a file that is not there.
func TestAFileOutsideTheUsersJobsIsRefusedAndStays(t *testing.T) {
	cases := []struct {
		name  string
		lay   func(t *testing.T, g ground) string
		label string
		cause string
	}{
		{"a job of every user", func(t *testing.T, g ground) string {
			file := filepath.Join(g.root, "Library", "LaunchAgents", "com.vendor.agent.plist")
			g.lay(t, file, plist("/Library/Vendor/agent"))
			return file
		}, "com.vendor.agent", "system.no-file"},
		{"a linked folder", func(t *testing.T, g ground) string {
			elsewhere := filepath.Join(g.root, "elsewhere")
			if err := os.Rename(filepath.Join(g.home, "Library", "LaunchAgents"), elsewhere); err != nil {
				t.Fatal(err)
			}
			if err := os.Symlink(elsewhere, filepath.Join(g.home, "Library", "LaunchAgents")); err != nil {
				t.Fatal(err)
			}
			return filepath.Join(elsewhere, "com.example.backup.plist")
		}, "com.example.backup", "system.link"},
		{"a file that is not there", func(t *testing.T, g ground) string {
			return ""
		}, "com.example.sync", "system.no-file"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			g := mac(t)
			g.system.Ground.Jobs["com.vendor.agent"] = program.Job{}
			stays := c.lay(t, g)
			machine := g.on()
			exit, _, refused := machine.Command("automations", "remove", "--on", "mac", c.label, "--confirm", c.label)
			if exit != 2 || !strings.HasPrefix(refused, "automations.outside: mac: "+c.label+": "+c.cause) {
				t.Errorf("exit %d, refused %q", exit, refused)
			}
			if !slices.Equal(runs(machine), []string{"launchctl list"}) {
				t.Errorf("ran %q", machine.Ran)
			}
			if stays != "" {
				if _, err := os.Lstat(stays); err != nil {
					t.Errorf("the file outside is gone: %v", err)
				}
			}
			if _, answered, _ := machine.Command("automations", "list", "--on", "mac", "--all"); !strings.Contains(answered, `"label":"`+c.label+`"`) {
				t.Errorf("the job is no longer listed: %s", answered)
			}
		})
	}
	if !strings.Contains(contract.Outside.Repair, "`sudo launchctl bootout gui/$(id -u)/<label>`, then `sudo rm /Library/LaunchAgents/<label>.plist`") {
		t.Errorf("the refusal does not name the commands to type: %q", contract.Outside.Repair)
	}
}

// invariant: the file of a job is named from the user's jobs and never climbs out of them: a listed label that would
// make its path climb is refused, and nothing is taken out or deleted.
func TestALabelThatWouldClimbDeletesNothing(t *testing.T) {
	g := mac(t)
	g.system.Ground.Jobs["../../.zshrc"] = program.Job{}
	machine := g.on()
	exit, _, refused := machine.Command("automations", "remove", "--on", "mac", "../../.zshrc", "--confirm", "../../.zshrc")
	if exit == 0 || !strings.HasPrefix(refused, "automations.outside: mac") {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if !slices.Equal(runs(machine), []string{"launchctl list"}) {
		t.Errorf("ran %q", machine.Ran)
	}
}

// invariant: on a machine the engine holds no door to, nothing is deleted: the removal is refused before anything
// is stopped, and the list judges no orphan.
func TestAMachineWithNoDoorDeletesNothing(t *testing.T) {
	machine := extensiontest.NewMachine("mac", automations.Extension()).On(mac(t).system)
	exit, _, refused := machine.Command("automations", "remove", "--on", "mac", "com.example.backup", "--confirm", "com.example.backup")
	if exit != 2 || !strings.HasPrefix(refused, "automations.outside: mac: com.example.backup: system.no-door: mac") {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if _, answered, _ := machine.Command("automations", "list", "--on", "mac"); strings.Contains(answered, `"orphan"`) {
		t.Errorf("an orphan judged with no door: %s", answered)
	}
}

// invariant: an automation never reaches root: a job the user's domain does not hold, a job of the whole system among
// them, is refused with the line its administrator types, after one read and no run of sudo; and the extension
// declares no grant of root, so its handle refuses any admin step before a port is asked.
func TestAnAutomationNeverReachesRoot(t *testing.T) {
	machine := mac(t).on()
	exit, _, refused := machine.Command("automations", "remove", "--on", "mac", "com.apple.system-wide", "--confirm", "com.apple.system-wide")
	if exit != 2 || refused != "automations.not-yours: mac: com.apple.system-wide" {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if !strings.Contains(contract.NotYours.Repair, "run it yourself in a terminal: `sudo launchctl bootout system/<label>`") {
		t.Errorf("the refusal does not name the command to type: %q", contract.NotYours.Repair)
	}
	if !slices.Equal(runs(machine), []string{"launchctl list"}) {
		t.Errorf("ran %q", machine.Ran)
	}
	if _, err := machine.Root(context.Background(), "bootout"); err == nil || err.Error() != "extension.not-granted: automations: run-as-root" {
		t.Errorf("a reach of root: %v", err)
	}
}

// invariant: Spwn's own job is refused before anything runs: Spwn starts and ends it itself.
func TestSpwnsOwnJobIsNeverRemovedFromHere(t *testing.T) {
	machine := mac(t).on()
	if exit, _, refused := machine.Command("automations", "remove", "--on", "mac", "sh.spwn.next", "--confirm", "sh.spwn.next"); exit != 2 || refused != "automations.spwns-own: sh.spwn.next" || len(machine.Ran) != 0 {
		t.Errorf("exit %d, refused %q, ran %q", exit, refused, machine.Ran)
	}
}

// value: the opening of the labels of the jobs the released Spwn owns on the machine of a proof, and its engine's job,
// which waits after a last run that failed, laid with its file in the user's jobs.
const (
	releasedOpening = "com.example.released."
	releasedEngine  = releasedOpening + "engine"
)

func beside(t *testing.T) (ground, *extensiontest.Machine) {
	t.Helper()
	g := mac(t)
	g.system.Ground.Jobs[releasedEngine] = program.Job{Exit: 1}
	g.lay(t, filepath.Join(g.home, "Library", "LaunchAgents", releasedEngine+".plist"), plist(backup))
	return g, g.on().Releasing(releasedOpening)
}

// invariant: a job the released Spwn owns on the machine is refused before anything runs, by the core's refusal of a
// call that acts on a machine the released Spwn holds: it is never stopped, and its file stays.
func TestAJobOfTheReleasedSpwnIsNeverRemovedFromHere(t *testing.T) {
	g, machine := beside(t)
	exit, answered, refused := machine.Command("automations", "remove", "--on", "mac", releasedEngine, "--confirm", releasedEngine)
	if exit != 2 || answered != "" || refused != "extension.released: automations.remove" || len(machine.Ran) != 0 {
		t.Errorf("exit %d, answered %q, refused %q, ran %q", exit, answered, refused, machine.Ran)
	}
	if _, err := os.Lstat(filepath.Join(g.home, "Library", "LaunchAgents", releasedEngine+".plist")); err != nil {
		t.Errorf("the released Spwn's file is gone: %v", err)
	}
	if contract.Released.When != "the job is still run by the released Spwn" {
		t.Errorf("the refusal says %q", contract.Released.When)
	}
}

// invariant: the list judges a job of the released Spwn Spwn's own, failing or not, and the page never offers its
// removal: it offers it for the four jobs of the owner's and no other.
func TestThePageNeverOffersTheRemovalOfAJobOfTheReleasedSpwn(t *testing.T) {
	_, machine := beside(t)
	_, answered, _ := machine.Command("automations", "list", "--on", "mac", "--all")
	if !strings.Contains(answered, `{"label":"`+releasedEngine+`","group":"spwn","app":"","run":"waiting","pid":0,"exit":1}`) {
		t.Errorf("the released Spwn's job is not Spwn's own: %s", answered)
	}
	document, err := automations.Extension().Pages[0].Blocks(json.RawMessage(answered))
	if err != nil {
		t.Fatal(err)
	}
	drawn, _ := json.Marshal(document)
	if removals := strings.Count(string(drawn), `"call":"automations.remove"`); removals != 4 || strings.Contains(string(drawn), `"label":"`+releasedEngine+`"}`) {
		t.Errorf("%d removals offered, want 4, none of the released Spwn's: %s", removals, drawn)
	}
}

// invariant: the page is one table of the jobs the list said whole, in its order, with the groups it folded beside
// it, and offers removal, asking the label typed again, for every job but Spwn's own.
func TestThePageOffersRemovalForEveryJobItSaysButSpwnsOwn(t *testing.T) {
	machine := mac(t).on()
	_, answered, _ := machine.Command("automations", "list", "--on", "mac", "--all")
	document, err := automations.Extension().Pages[0].Blocks(json.RawMessage(answered))
	if err != nil {
		t.Fatal(err)
	}
	drawn, _ := json.Marshal(document)
	if removals := strings.Count(string(drawn), `"call":"automations.remove"`); removals != 4 {
		t.Errorf("%d removals offered, want 4: %s", removals, drawn)
	}
	if strings.Contains(string(drawn), `"label":"sh.spwn.next"}`) || !strings.Contains(string(drawn), `"kind":"name"`) {
		t.Errorf("the page: %s", drawn)
	}
	_, answered, _ = machine.Command("automations", "list", "--on", "mac")
	document, err = automations.Extension().Pages[0].Blocks(json.RawMessage(answered))
	if err != nil {
		t.Fatal(err)
	}
	if drawn, _ := json.Marshal(document); !strings.Contains(string(drawn), "2 on mac · folded: 1 spwn, 1 known, 1 unknown") {
		t.Errorf("the folded groups are not said: %s", drawn)
	}
}
