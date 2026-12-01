package specs_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/engine/engine/specs/replaced"
	doors "spwn.sh/core/engine/system"
	system "spwn.sh/core/engine/system/contract"
	systems "spwn.sh/core/engine/system/specs/fake"
	vaults "spwn.sh/core/engine/vault/specs/fake"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/secret"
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

// value: the keychain of a Mac, as the vault reaches it, where Spwn's vault kept two items, beside an item another
// program keeps under its own service.
func kept(t *testing.T) *vaults.Keychain {
	t.Helper()
	keys := &vaults.Keychain{Others: map[string]map[string][]byte{"com.other": {"token": []byte("theirs")}}}
	for _, item := range []string{"vault.head", "vault.github"} {
		if err := keys.Keep(context.Background(), item, secret.Hold(item, []byte("value of "+item))); err != nil {
			t.Fatal(err)
		}
	}
	return keys
}

// value: whether the item another program keeps in the keychain is as it was laid.
func untouched(keys *vaults.Keychain) bool {
	return len(keys.Others) == 1 && len(keys.Others["com.other"]) == 1 && string(keys.Others["com.other"]["token"]) == "theirs"
}

// value: the command line of an engine whose home is a folder of the proof, which nothing reads: the folder `.local`
// of that home is the one handed, at `/Applications` unless said.
func uninstalling(t *testing.T, process engine.Process, home string, apps, local system.Files, keys engine.Keychain) command.Program {
	t.Helper()
	return uninstallingAt(t, process, home, "/Applications", apps, local, keys)
}

func uninstallingAt(t *testing.T, process engine.Process, home, at string, apps, local system.Files, keys engine.Keychain) command.Program {
	t.Helper()
	world := engine.World{Project: t.TempDir(), Process: process, Install: engine.Installed{
		Version: "1.0.0", At: at, App: "Spwn Next.app", Program: program, Apps: apps, Local: local, Keychain: keys,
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
	keys := kept(t)
	told := uninstalling(t, ending{&ended}, t.TempDir(), apps, local, keys)
	exit, _, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"})
	if exit == 0 || !strings.Contains(refused, "engine.still-open") {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Other.app", "Spwn Next.app"}) {
		t.Errorf("the apps are %v", names)
	}
	if names := local.Names("bin"); !slices.Equal(names, []string{"other", "spwn-next", "tool"}) {
		t.Errorf("the commands are %v", names)
	}
	if items := keys.Items(); len(items) != 2 || !untouched(keys) {
		t.Errorf("the keychain holds %v of Spwn's, and %v of others'", items, keys.Others)
	}
}

// invariant: an uninstall is confirmed by its own word typed again, `--confirm uninstall`, as the approved command
// says, and by nothing else: `--yes` is no word for it, and no word or another word takes nothing away.
func TestAnUninstallIsConfirmedByItsWordTypedAgain(t *testing.T) {
	apps, local := uninstallable(t)
	keys := kept(t)
	told := uninstalling(t, closed{}, t.TempDir(), apps, local, keys)
	for _, said := range []struct {
		args    []string
		refused string
	}{
		{[]string{"uninstall", "--yes"}, "command.bad-usage: spwn engine uninstall [--plan] [--confirm uninstall] [--json]"},
		{[]string{"uninstall"}, "confirmation.word-needed: uninstall: the app of Spwn, its command on PATH, and what it keeps on this Mac: its memory, its log and its items in the keychain"},
		{[]string{"uninstall", "--confirm", "reset"}, "confirmation.mismatch: reset"},
	} {
		if exit, _, refused := told.Told(context.Background(), said.args); exit != 2 || refused != said.refused {
			t.Errorf("%q: exit %d, refused %q\n want %q", said.args, exit, refused, said.refused)
		}
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Other.app", "Spwn Next.app"}) {
		t.Fatalf("an uninstall nobody confirmed took the apps to %v", names)
	}
	if exit, _, refused := told.Told(context.Background(), []string{"uninstall", "--confirm", "uninstall"}); exit != 0 {
		t.Errorf("confirmed: exit %d, refused %q", exit, refused)
	}
	if names := apps.Names("."); !slices.Equal(names, []string{"Other.app"}) {
		t.Errorf("confirmed, the apps are %v", names)
	}
}

// invariant: an uninstall takes away the link to its app, its state, its app and the items of its service in the
// keychain, and nothing else: another program's links, state and items, another app and the disks of the machines
// stay, and the disks are said where they are. Run again, it finds nothing left to take and says so with no error.
func TestAnUninstallLeavesNothingButWhatIsNotItsOwn(t *testing.T) {
	apps, local := uninstallable(t)
	home, keys := t.TempDir(), kept(t)
	told := uninstalling(t, closed{}, home, apps, local, keys)
	exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"})
	disks := `{"path":"` + home + `/.local/share/spwn-next","why":"the disks of your machines and what they hold; remove it by hand once you no longer want them"}`
	want := `{"removed":["` + home + `/.local/bin/spwn-next","` + home + `/.local/state/spwn-next","/Applications/Spwn Next.app","keychain: sh.spwn.next"],"left":[` + disks + "]}\n"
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
	if items := keys.Items(); len(items) != 0 || !untouched(keys) {
		t.Errorf("the keychain holds %v of Spwn's, and %v of others'", items, keys.Others)
	}
	exit, answered, refused = told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"})
	if again := `{"removed":[],"left":[` + disks + "]}\n"; exit != 0 || answered != again {
		t.Errorf("run again: exit %d, answered %q, refused %q", exit, answered, refused)
	}
}

// invariant: the plan of an uninstall names the owner's ssh configuration by the path its block is taken back from:
// `.ssh/config` in his home, never in the folder `.local`.
func TestAnUninstallPlanNamesTheSshConfigurationItEdits(t *testing.T) {
	apps, local := uninstallable(t)
	home := t.TempDir()
	world := engine.World{Project: t.TempDir(), Process: closed{}, Install: engine.Installed{
		Version: "1.0.0", At: "/Applications", App: "Spwn Next.app", Program: program, Apps: apps, Local: local, Keychain: kept(t),
	}}
	spaces := engine.Spaces{Fleet: func(engine.Reach) (engine.Fleet, error) {
		return engine.Fleet{Unled: func(context.Context) error { return nil }}, nil
	}}
	composed, err := engine.Over(fake.Configuration{Variables: map[string]string{"HOME": home}}, &fake.Clock{}, world, spaces)
	if err != nil {
		t.Fatal(err)
	}
	told := command.Program{Name: "spwn", Calls: composed.Calls}
	exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--plan"})
	if exit != 0 || !strings.Contains(answered, `"`+home+`/.ssh/config"`) || strings.Contains(answered, ".local/.ssh") {
		t.Errorf("exit %d, refused %q, answered %s; want %s/.ssh/config among the writes", exit, refused, answered, home)
	}
}

// invariant: a part that cannot be taken away stops the uninstall there and is said: the parts before it are gone, and
// it stays.
func TestAnUninstallSaysThePartItCouldNotTakeAway(t *testing.T) {
	apps, local := uninstallable(t)
	home := t.TempDir()
	told := uninstalling(t, closed{}, home, doors.ReadOnly(apps, "the apps"), local, kept(t))
	exit, _, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"})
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
		told := uninstalling(t, closed{}, home, apps, local, kept(t))
		exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"})
		if exit != 0 || !strings.Contains(answered, `{"path":"`+home+`/.local/bin/spwn-next","why":"it is no link Spwn made to its app, so it was kept as it is"}`) {
			t.Errorf("exit %d, answered %q, refused %q", exit, answered, refused)
		}
		if names := local.Names("bin"); !slices.Contains(names, "spwn-next") {
			t.Errorf("the commands are %v", names)
		}
	}
}

// invariant: with no keychain handed, the uninstall forgets Spwn's items in the login keychain of the home the
// configuration names, through `security` alone, naming the program's service and that file; a home that is no whole
// path opens no keychain, and the items are said left.
func TestAnUninstallForgetsInTheLoginKeychainOfTheHomeNamed(t *testing.T) {
	home := t.TempDir()
	for _, c := range []struct {
		home, reached string
	}{
		{home, filepath.Join(home, "Library", "Keychains", "login.keychain-db")},
		{"a/home/in/part", ""},
	} {
		apps, local := uninstallable(t)
		deleted := 0
		mac := &systems.Runner{Programs: map[string]systems.Program{"/usr/bin/security": {Answers: func(system.Command) system.Ran {
			deleted++
			if deleted > 2 {
				return system.Ran{Exit: 44}
			}
			return system.Ran{}
		}}}}
		world := engine.World{Project: t.TempDir(), Process: closed{}, Install: engine.Installed{
			Version: "1.0.0", At: "/Applications", App: "Spwn Next.app", Program: program, Apps: apps, Local: local, Login: engine.LoginOf(mac),
		}}
		composed, err := engine.Over(fake.Configuration{Variables: map[string]string{"HOME": c.home}}, &fake.Clock{}, world, engine.Spaces{})
		if err != nil {
			t.Fatal(err)
		}
		told := command.Program{Name: "spwn", Calls: composed.Calls}
		exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"})
		asked := mac.Asked()
		if c.reached == "" {
			if len(asked) != 0 || !strings.Contains(answered, `"path":"keychain: sh.spwn.next"`) {
				t.Errorf("%s: ran %v, exit %d, answered %q, refused %q", c.home, systems.Words(asked), exit, answered, refused)
			}
			continue
		}
		if exit != 0 || !strings.Contains(answered, `"keychain: sh.spwn.next"]`) || len(asked) != 3 {
			t.Fatalf("%s: exit %d, answered %q, refused %q, ran %d", c.home, exit, answered, refused, len(asked))
		}
		for _, command := range asked {
			if want := []string{"delete-generic-password", "-s", "sh.spwn.next", c.reached}; !slices.Equal(command.Args, want) {
				t.Errorf("%s: ran %v, want %v", c.home, command.Args, want)
			}
		}
	}
}

// invariant: the items of Spwn in the keychain are taken away by the vault alone, which holds the one door to the
// keychain: after an uninstall the vault's keychain holds none of them, every item of another service is as it was,
// and no program of this Mac was run to reach it.
func TestAnUninstallForgetsSpwnsItemsThroughTheVaultAlone(t *testing.T) {
	apps, local := uninstallable(t)
	keys := kept(t)
	world := engine.World{Project: t.TempDir(), Process: closed{}, Install: engine.Installed{
		Version: "1.0.0", At: "/Applications", App: "Spwn Next.app", Program: program, Apps: apps, Local: local, Keychain: keys,
	}}
	mac := &systems.Runner{Programs: map[string]systems.Program{}}
	composed, err := engine.Over(fake.Configuration{Variables: map[string]string{"HOME": t.TempDir()}}, &fake.Clock{}, world, engine.Spaces{Mac: mac})
	if err != nil {
		t.Fatal(err)
	}
	told := command.Program{Name: "spwn", Calls: composed.Calls}
	exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"})
	if exit != 0 || !strings.Contains(answered, `"keychain: sh.spwn.next"]`) {
		t.Fatalf("exit %d, answered %q, refused %q", exit, answered, refused)
	}
	if items := keys.Items(); len(items) != 0 {
		t.Errorf("the vault's keychain still holds %v", items)
	}
	if !untouched(keys) {
		t.Errorf("the items of other services are %v", keys.Others)
	}
	if asked := mac.Asked(); len(asked) != 0 {
		t.Errorf("a program of this Mac was run: %v", systems.Words(asked))
	}
}

// invariant: the items of the program's service in the keychain that cannot be taken away are left and said, with
// why, in words a person reads and with no code, and the rest of the uninstall is done: with no keychain to reach,
// and with a keychain that refuses, whose items all stay.
func TestAnUninstallSaysTheKeychainItemsItLeft(t *testing.T) {
	refusing := kept(t)
	refusing.Refusing = true
	for _, c := range []struct {
		does string
		keys engine.Keychain
	}{
		{"with no keychain", nil},
		{"with a keychain that refuses", refusing},
	} {
		apps, local := uninstallable(t)
		home := t.TempDir()
		told := uninstalling(t, closed{}, home, apps, local, c.keys)
		exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"})
		why := `{"path":"keychain: sh.spwn.next","why":"the keychain could not be reached, or did not let them go, so the items Spwn keeps there are left; remove them in Keychain Access"}`
		if exit != 0 || !strings.Contains(answered, why) || strings.Contains(answered, `"keychain: sh.spwn.next"]`) {
			t.Errorf("%s: exit %d, answered %q, refused %q", c.does, exit, answered, refused)
		}
		if names := apps.Names("."); !slices.Equal(names, []string{"Other.app"}) {
			t.Errorf("%s: the apps are %v", c.does, names)
		}
	}
	refusing.Refusing = false
	if items := refusing.Items(); len(items) != 2 || !untouched(refusing) {
		t.Errorf("a keychain that refuses lost %v of Spwn's, and holds %v of others'", items, refusing.Others)
	}
}

// value: what a home holds, entry by entry below it: a folder by its mode, a file by its mode and the SHA-256 of its
// bytes, a link by its target.
func held(t *testing.T, home string) map[string]string {
	t.Helper()
	seen := map[string]string{}
	err := filepath.WalkDir(home, func(name string, entry fs.DirEntry, err error) error {
		if err != nil || name == home {
			return err
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		relative, _ := filepath.Rel(home, name)
		switch {
		case info.Mode()&fs.ModeSymlink != 0:
			target, err := os.Readlink(name)
			seen[relative] = "link " + target
			return err
		case info.IsDir():
			seen[relative] = "folder " + info.Mode().String()
		default:
			data, err := os.ReadFile(name)
			sum := sha256.Sum256(data)
			seen[relative] = "file " + info.Mode().String() + " " + hex.EncodeToString(sum[:])
			return err
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return seen
}

// value: a home of a Mac where the released program runs, as `replaced` lays it, with Spwn Next's app, link,
// state and disks beside it.
func shared(t *testing.T) string {
	t.Helper()
	home := replaced.Home(t)
	replaced.Lay(t, home, "Applications/Spwn Next.app/"+program, "1.0.0", 0o755)
	replaced.Lay(t, home, ".local/state/spwn-next/logs/engine.log", "line", 0o600)
	replaced.Lay(t, home, ".local/share/spwn-next/vms/dev/disk.img", "disk", 0o600)
	if err := os.Symlink(filepath.Join(home, "Applications/Spwn Next.app", program), filepath.Join(home, ".local/bin/spwn-next")); err != nil {
		t.Fatal(err)
	}
	return home
}

// invariant: on a real home, through the real door, an uninstall takes away Spwn Next's link, state and app, and
// every other entry of the home is as it was: the same mode, the same bytes, the same target, the released program's
// commands and folders first.
func TestAnUninstallOnASharedHomeLeavesEveryOtherEntryAsItWas(t *testing.T) {
	home := shared(t)
	before := held(t, home)
	apps, err := doors.Folder(filepath.Join(home, "Applications"))
	if err != nil {
		t.Fatal(err)
	}
	local, err := doors.Folder(filepath.Join(home, ".local"))
	if err != nil {
		t.Fatal(err)
	}
	told := uninstallingAt(t, closed{}, home, filepath.Join(home, "Applications"), apps, local, kept(t))
	if exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"}); exit != 0 {
		t.Fatalf("exit %d, answered %q, refused %q", exit, answered, refused)
	}
	want := without(before, ".local/bin/spwn-next", ".local/state/spwn-next", "Applications/Spwn Next.app")
	if len(want) == len(before) {
		t.Fatal("the home holds nothing of Spwn Next to take away")
	}
	alike(t, want, held(t, home))
}

// value: every entry of a home as it was and as it is, each said where they differ: an entry gone, come or changed.
func alike(t *testing.T, want, after map[string]string) {
	t.Helper()
	for _, name := range slices.Sorted(maps.Keys(maps.Collect(func(yield func(string, bool) bool) {
		for name := range want {
			yield(name, true)
		}
		for name := range after {
			yield(name, true)
		}
	}))) {
		if want[name] != after[name] {
			t.Errorf("%s: was %q, is %q", name, want[name], after[name])
		}
	}
}

// value: what a home held, without Spwn Next's own entries, each by its name and everything under it.
func without(seen map[string]string, own ...string) map[string]string {
	left := maps.Clone(seen)
	maps.DeleteFunc(left, func(name, _ string) bool {
		return slices.ContainsFunc(own, func(one string) bool { return name == one || strings.HasPrefix(name, one+"/") })
	})
	return left
}

// invariant: on a real home, through the real door, an upgrade that its new engine answered, and then an uninstall,
// leave the released Spwn's app and its whole tree, and every other entry of the home, with the same mode and the
// same bytes: the upgrade changes Spwn Next's app and the one build before it alone, and the uninstall takes both.
func TestAnUpgradeAndAnUninstallOnASharedHomeLeaveTheReleasedSpwnAsItWas(t *testing.T) {
	home := shared(t)
	at := filepath.Join(home, "Applications")
	before := held(t, home)
	if _, there := before["Applications/Spwn.app/Contents/MacOS/Spwn"]; !there {
		t.Fatal("the home holds no released Spwn")
	}
	apps, err := doors.Folder(at)
	if err != nil {
		t.Fatal(err)
	}
	local, err := doors.Folder(filepath.Join(home, ".local"))
	if err != nil {
		t.Fatal(err)
	}
	releases, mac := &page{}, &systems.Runner{Programs: map[string]systems.Program{
		systems.Codesign: systems.Signed(map[string]string{filepath.Join(at, "Spwn Next.app"): team, filepath.Join(at, ".Spwn Next.app.next"): team}),
	}}
	release(releases, mac, "1.1.0")
	mac.Programs[filepath.Join(at, "Spwn Next.app", program)] = mac.Programs["/Applications/Spwn Next.app/"+program]
	var trial engine.Trial
	world := engine.World{Project: t.TempDir(), Process: trying{&trial}, Install: engine.Installed{
		Version: "1.0.0", Releases: releases, At: at, App: "Spwn Next.app", Program: program, Apps: apps, Signatures: doors.Codesign(mac),
	}}
	composed, err := engine.Over(fake.Configuration{Variables: map[string]string{"HOME": home}}, &fake.Clock{}, world, engine.Spaces{Mac: mac})
	if err != nil {
		t.Fatal(err)
	}
	told := command.Program{Name: "spwn", Calls: composed.Calls}
	if exit, answered, refused := told.Told(context.Background(), []string{"engine", "upgrade"}); exit != 0 || !strings.Contains(answered, `"installed":true`) {
		t.Fatalf("upgrade: exit %d, answered %q, refused %q", exit, answered, refused)
	}
	if err := trial.Kept(context.Background()); err != nil {
		t.Fatal(err)
	}
	upgraded := held(t, home)
	if _, kept := upgraded["Applications/.Spwn Next.app.prev/"+program]; !kept {
		t.Error("the build before is not kept beside the app")
	}
	alike(t, without(before, "Applications/Spwn Next.app"), without(upgraded, "Applications/Spwn Next.app", "Applications/.Spwn Next.app.prev"))

	told = uninstallingAt(t, closed{}, home, at, apps, local, kept(t))
	if exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--confirm", "uninstall"}); exit != 0 {
		t.Fatalf("uninstall: exit %d, answered %q, refused %q", exit, answered, refused)
	}
	alike(t, without(before, ".local/bin/spwn-next", ".local/state/spwn-next", "Applications/Spwn Next.app"), held(t, home))
}
