package specs_test

import (
	"context"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	doors "spwn.sh/core/engine/system"
	system "spwn.sh/core/engine/system/contract"
	systems "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/command"
)

// value: a process no engine answers for: Spwn is closed.
type closed struct{}

func (closed) End(bool)                              {}
func (closed) Try(engine.Trial)                      {}
func (closed) Held() bool                            { return false }
func (closed) Answers() bool                         { return false }
func (closed) Foreign() string                       { return "" }
func (closed) Stale() string                         { return "" }
func (closed) First(string, []string) (string, bool) { return "", false }

// value: a Mac where Spwn is installed: its app in `/Applications`, and in the folder `.local` of the home the link
// the installer made, two links of another program beside it, that program's state, the state of this one and the
// disks of a machine.
func uninstallable(t *testing.T) (apps, local *systems.Files) {
	t.Helper()
	apps, local = systems.NewFiles(), systems.NewFiles()
	apps.Lay("Spwn Next.app/"+program, []byte("1.0.0"), 0o755)
	apps.Lay("Other.app/Contents/Info.plist", []byte("theirs"), 0o644)
	local.Link("bin/spwn-next", "/Applications/Spwn Next.app/"+program)
	local.Link("bin/other", "/opt/other/bin/other")
	local.Link("bin/tool", "/opt/other/bin/tool")
	local.Lay("state/spwn-next/logs/engine.log", []byte("line"), 0o600)
	local.Lay("state/spwn-next/memory/rows", []byte("rows"), 0o600)
	local.Lay("state/other/kept", []byte("another program's"), 0o600)
	local.Lay("share/spwn-next/vms/dev/disk.img", []byte("disk"), 0o600)
	return apps, local
}

// value: the command line of an engine whose home is a folder of the proof, which nothing reads: the folder `.local`
// of that home is the fake handed.
func uninstalling(t *testing.T, process engine.Process, home string, apps system.Files, local *systems.Files) command.Program {
	t.Helper()
	world := engine.World{Project: t.TempDir(), Process: process, Install: engine.Installed{
		Version: "1.0.0", At: "/Applications", App: "Spwn Next.app", Program: program, Apps: apps, Local: local,
	}}
	composed, err := engine.Over(fake.Configuration{Variables: map[string]string{"HOME": home}}, &fake.Clock{}, world, engine.Spaces{})
	if err != nil {
		t.Fatal(err)
	}
	return command.Program{Name: "spwn", Calls: composed.Calls}
}

// invariant: an uninstall while Spwn is open takes nothing away.
func TestAnUninstallWhileSpwnIsOpenTakesNothing(t *testing.T) {
	ended := false
	apps, local := uninstallable(t)
	told := uninstalling(t, ending{&ended}, t.TempDir(), apps, local)
	exit, _, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--yes"})
	if exit == 0 || !strings.Contains(refused, "engine.still-open") {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Other.app", "Spwn Next.app"}) {
		t.Errorf("the apps are %v", names)
	}
	if names := local.Names("bin"); !slices.Equal(names, []string{"other", "spwn-next", "tool"}) {
		t.Errorf("the commands are %v", names)
	}
}

// invariant: an uninstall takes away the link to its app, its state and its app, and nothing else: another program's
// links and state, another app and the disks of the machines stay, and the disks are said where they are. Run again,
// it finds nothing left to take and says so with no error.
func TestAnUninstallLeavesNothingButWhatIsNotItsOwn(t *testing.T) {
	apps, local := uninstallable(t)
	home := t.TempDir()
	told := uninstalling(t, closed{}, home, apps, local)
	exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--yes"})
	disks := `{"path":"` + home + `/.local/share/spwn-next","why":"the disks of your machines and what they hold; remove it by hand once you no longer want them"}`
	want := `{"removed":["` + home + `/.local/bin/spwn-next","` + home + `/.local/state/spwn-next","/Applications/Spwn Next.app"],"left":[` + disks + "]}\n"
	if exit != 0 || answered != want {
		t.Fatalf("exit %d, refused %q\n answered %s\n     want %s", exit, refused, answered, want)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Other.app"}) {
		t.Errorf("the apps are %v", names)
	}
	if names := local.Names("bin"); !slices.Equal(names, []string{"other", "tool"}) {
		t.Errorf("the commands are %v", names)
	}
	if names := local.Names("state"); !slices.Equal(names, []string{"other"}) {
		t.Errorf("the states are %v", names)
	}
	if data, _, _, _ := local.Holds("share/spwn-next/vms/dev/disk.img"); string(data) != "disk" {
		t.Errorf("the disk holds %q", data)
	}
	exit, answered, refused = told.Told(context.Background(), []string{"engine", "uninstall", "--yes"})
	if again := `{"removed":[],"left":[` + disks + "]}\n"; exit != 0 || answered != again {
		t.Errorf("run again: exit %d, answered %q, refused %q", exit, answered, refused)
	}
}

// invariant: a part that cannot be taken away stops the uninstall there and is said: the parts before it are gone, and
// it stays.
func TestAnUninstallSaysThePartItCouldNotTakeAway(t *testing.T) {
	apps, local := uninstallable(t)
	home := t.TempDir()
	told := uninstalling(t, closed{}, home, doors.ReadOnly(apps, "the apps"), local)
	exit, _, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--yes"})
	if exit == 0 || !strings.Contains(refused, "engine.unremoved: /Applications/Spwn Next.app") {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if names := local.Names("state"); !slices.Equal(names, []string{"other"}) {
		t.Errorf("the states are %v", names)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Other.app", "Spwn Next.app"}) {
		t.Errorf("the apps are %v", names)
	}
}

// invariant: a file at the name of the command's link, or a link to anything but the app, was put there by another
// program or by hand: it is kept, and said.
func TestAnUninstallKeepsWhatAnotherPutAtItsCommand(t *testing.T) {
	for _, put := range []func(*systems.Files){
		func(local *systems.Files) { local.Lay("bin/spwn-next", []byte("#!/bin/sh\n"), 0o755) },
		func(local *systems.Files) { local.Link("bin/spwn-next", "/opt/elsewhere/spwn-next") },
	} {
		apps, local := uninstallable(t)
		_ = local.Unlink(context.Background(), "bin/spwn-next", "/Applications/Spwn Next.app/"+program)
		put(local)
		home := t.TempDir()
		told := uninstalling(t, closed{}, home, apps, local)
		exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--yes"})
		if exit != 0 || !strings.Contains(answered, `{"path":"`+home+`/.local/bin/spwn-next","why":"it is no link Spwn made to its app, so it was kept as it is"}`) {
			t.Errorf("exit %d, answered %q, refused %q", exit, answered, refused)
		}
		if names := local.Names("bin"); !slices.Contains(names, "spwn-next") {
			t.Errorf("the commands are %v", names)
		}
	}
}
