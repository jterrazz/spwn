package specs_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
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

// value: a keychain of this Mac, by service and the names of its items; one that refuses answers its error.
type keychain struct {
	items   map[string][]string
	refuses error
	asked   []string
}

func (k *keychain) Forget(_ context.Context, service string) (int, error) {
	k.asked = append(k.asked, service)
	if k.refuses != nil {
		return 0, k.refuses
	}
	gone := len(k.items[service])
	delete(k.items, service)
	return gone, nil
}

// value: the keychain of a Mac where Spwn kept two items, beside an item of another program.
func kept() *keychain {
	return &keychain{items: map[string][]string{"sh.spwn.next": {"head", "github"}, "com.other": {"token"}}}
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
	keys := kept()
	told := uninstalling(t, ending{&ended}, t.TempDir(), apps, local, keys)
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
	if len(keys.asked) != 0 {
		t.Errorf("the keychain was asked to forget %v", keys.asked)
	}
}

// invariant: an uninstall takes away the link to its app, its state, its app and the items of its service in the
// keychain, and nothing else: another program's links, state and items, another app and the disks of the machines
// stay, and the disks are said where they are. Run again, it finds nothing left to take and says so with no error.
func TestAnUninstallLeavesNothingButWhatIsNotItsOwn(t *testing.T) {
	apps, local := uninstallable(t)
	home, keys := t.TempDir(), kept()
	told := uninstalling(t, closed{}, home, apps, local, keys)
	exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--yes"})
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
	if !slices.Equal(keys.asked, []string{"sh.spwn.next"}) || len(keys.items) != 1 || keys.items["com.other"] == nil {
		t.Errorf("the keychain was asked %v and holds %v", keys.asked, keys.items)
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
	told := uninstalling(t, closed{}, home, doors.ReadOnly(apps, "the apps"), local, kept())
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
		told := uninstalling(t, closed{}, home, apps, local, kept())
		exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--yes"})
		if exit != 0 || !strings.Contains(answered, `{"path":"`+home+`/.local/bin/spwn-next","why":"it is no link Spwn made to its app, so it was kept as it is"}`) {
			t.Errorf("exit %d, answered %q, refused %q", exit, answered, refused)
		}
		if names := local.Names("bin"); !slices.Contains(names, "spwn-next") {
			t.Errorf("the commands are %v", names)
		}
	}
}

// invariant: the items of the program's service in the keychain that cannot be taken away are left and said, with
// why, and the rest of the uninstall is done: with no keychain to reach, and with a keychain that refuses.
func TestAnUninstallSaysTheKeychainItemsItLeft(t *testing.T) {
	for _, c := range []struct {
		does string
		keys engine.Keychain
		why  string
	}{
		{"with no keychain", nil, "no keychain can be reached from here, so the items Spwn keeps there are left; remove them in Keychain Access"},
		{"with a locked keychain", &keychain{refuses: errors.New("the keychain is locked")}, "the keychain did not let them go, so they are left: the keychain is locked"},
	} {
		apps, local := uninstallable(t)
		home := t.TempDir()
		told := uninstalling(t, closed{}, home, apps, local, c.keys)
		exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--yes"})
		if exit != 0 || !strings.Contains(answered, `{"path":"keychain: sh.spwn.next","why":"`+c.why+`"}`) || strings.Contains(answered, `"keychain: sh.spwn.next"]`) {
			t.Errorf("%s: exit %d, answered %q, refused %q", c.does, exit, answered, refused)
		}
		if names := apps.Names("."); !slices.Equal(names, []string{"Other.app"}) {
			t.Errorf("%s: the apps are %v", c.does, names)
		}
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

// value: the name the released program, the one Spwn Next lives beside until the swap, gives its command and its
// folders in a home.
const theirs = "station"

// value: a home of a Mac as it is today, beside Spwn Next: the released program's state, data, configuration and
// cache under both shapes of their folders, its two commands as the scripts they are, Spwn Next's app, link, state
// and disks, and another app.
func today(t *testing.T) string {
	t.Helper()
	home, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	lay := func(name, data string, mode os.FileMode) {
		if err := os.MkdirAll(filepath.Join(home, filepath.Dir(name)), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(home, name), []byte(data), mode); err != nil {
			t.Fatal(err)
		}
		if err := os.Chmod(filepath.Join(home, name), mode); err != nil {
			t.Fatal(err)
		}
	}
	for _, folder := range []string{".local/state", ".local/share", ".config", ".cache", ".local/data", ".local/config", ".local/cache"} {
		lay(folder+"/"+theirs+"/kept.json", `{"of":"`+folder+`"}`, 0o600)
	}
	lay(".local/state/"+theirs+"/logs/engine.log", "a line of the released engine\n", 0o600)
	lay(".local/share/"+theirs+"/vms/dev/disk.img", "the disk of a machine", 0o600)
	lay(".config/"+theirs+"/config.yaml", "machines: {}\n", 0o644)
	lay(".cache/"+theirs+"/releases.json", "[]\n", 0o644)
	lay(".local/bin/"+theirs, "#!/bin/sh\nexec \"$HOME/.local/share/"+theirs+"/bin/"+theirs+"\" \"$@\"\n", 0o755)
	lay(".local/bin/tart", "#!/bin/sh\nexec /opt/homebrew/bin/tart \"$@\"\n", 0o755)
	lay("Applications/Spwn Next.app/"+program, "1.0.0", 0o755)
	lay("Applications/Other.app/Contents/Info.plist", "theirs", 0o644)
	lay(".local/state/spwn-next/logs/engine.log", "line", 0o600)
	lay(".local/share/spwn-next/vms/dev/disk.img", "disk", 0o600)
	if err := os.Symlink(filepath.Join(home, "Applications/Spwn Next.app", program), filepath.Join(home, ".local/bin/spwn-next")); err != nil {
		t.Fatal(err)
	}
	return home
}

// invariant: on a real home, through the real door, an uninstall takes away Spwn Next's link, state and app, and
// every other entry of the home is as it was: the same mode, the same bytes, the same target, the released program's
// commands and folders first.
func TestAnUninstallOnTodaysHomeLeavesEveryOtherEntryAsItWas(t *testing.T) {
	home := today(t)
	before := held(t, home)
	apps, err := doors.Folder(filepath.Join(home, "Applications"))
	if err != nil {
		t.Fatal(err)
	}
	local, err := doors.Folder(filepath.Join(home, ".local"))
	if err != nil {
		t.Fatal(err)
	}
	told := uninstallingAt(t, closed{}, home, filepath.Join(home, "Applications"), apps, local, kept())
	if exit, answered, refused := told.Told(context.Background(), []string{"engine", "uninstall", "--yes"}); exit != 0 {
		t.Fatalf("exit %d, answered %q, refused %q", exit, answered, refused)
	}
	want := maps.Clone(before)
	maps.DeleteFunc(want, func(name, _ string) bool {
		for _, own := range []string{".local/bin/spwn-next", ".local/state/spwn-next", "Applications/Spwn Next.app"} {
			if name == own || strings.HasPrefix(name, own+"/") {
				return true
			}
		}
		return false
	})
	if len(want) == len(before) {
		t.Fatal("the home holds nothing of Spwn Next to take away")
	}
	after := held(t, home)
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
