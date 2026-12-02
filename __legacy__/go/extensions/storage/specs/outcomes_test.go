package specs_test

import (
	"errors"
	"maps"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/specs/systems"
)

const mac = extension.ThisMac

// value: a home that holds npm's folder, and a file of the owner's beside it.
var npmHome = map[string]string{".npm/_cacache/index": "index", ".npm/_logs/a.log": "log", ".npmrc": "registry=https://registry.npmjs.org/\n"}

// value: a folder of the proof laid with files, each by its path from it.
func laid(t *testing.T, files map[string]string) string {
	t.Helper()
	root := t.TempDir()
	for name, data := range files {
		at := filepath.Join(root, name)
		if err := os.MkdirAll(filepath.Dir(at), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(data), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return root
}

func homed(t *testing.T, e extension.Extension, files map[string]string) *extensiontest.Machine {
	return extensiontest.NewMachine(mac, e).Homed(laid(t, files))
}

// value: a home whose `.npm` is a link to a folder outside it, which holds what the link would lose.
func linked(t *testing.T, e extension.Extension) *extensiontest.Machine {
	t.Helper()
	outside := laid(t, map[string]string{"_cacache/index": "elsewhere"})
	root := laid(t, map[string]string{".npmrc": "registry=https://registry.npmjs.org/\n"})
	if err := os.Symlink(outside, filepath.Join(root, ".npm")); err != nil {
		t.Fatal(err)
	}
	return extensiontest.NewMachine(mac, e).Homed(root)
}

func broken(t *testing.T, e extension.Extension, files map[string]string) *extensiontest.Machine {
	return extensiontest.NewMachine(mac, e).HomedFailing(laid(t, files), errors.New("the disk is gone"))
}

// value: where npm keeps its cache once its settings moved it, by its path from the home, as the case of npm
// `cache-moved` attests it.
const npmNow = ".cache/npm"

// value: the files of a home, and npm's settings in it set to a value of its cache, as a person writes it.
func set(files map[string]string, cache string) map[string]string {
	all := maps.Clone(files)
	all[".npmrc"] = "registry=https://registry.npmjs.org/\ncache=" + cache + "\n"
	return all
}

// value: the files of a home, and npm's settings in it as the attested case `cache-moved` lays them, which keep its
// cache at npmNow.
func settled(t *testing.T, files map[string]string) map[string]string {
	t.Helper()
	grounds, err := systems.Grounds()
	if err != nil {
		t.Fatal(err)
	}
	all := map[string]string{}
	maps.Copy(all, files)
	all[".npmrc"] = grounds["npm/moved"][".npmrc"]
	return all
}

// value: a home laid with files whose npm settings keep its cache at npmNow.
func leaving(t *testing.T, e extension.Extension, files map[string]string) *extensiontest.Machine {
	return homed(t, e, settled(t, files))
}

func brokenLeaving(t *testing.T, e extension.Extension, files map[string]string) *extensiontest.Machine {
	return broken(t, e, settled(t, files))
}

const (
	half  = "Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n"
	sweep = `for folder; do rm -rf -- "$HOME/$folder"; done`
)

// value: the command a free runs, as its machine is told what it prints.
var swept = append([]string{"sh", "-c", sweep, "sh"}, contract.Rebuilt...)

// invariant: every declared outcome of the four calls, once, through the command the core derives. A read runs on a
// fake system; a cache freed runs `sh`, which no model answers yet, so its machine is told what it prints. The
// streams are exact.
func TestEveryDeclaredOutcomeOfStorage(t *testing.T) {
	t.Chdir(t.TempDir())
	e := storage.Extension()
	shown := extensiontest.NewMachine("dev", e).On(systems.Ubuntu())
	freed := extensiontest.NewMachine("dev", e).Answer(half, 0, "df", "-Pk", "/").Answer("", 0, swept...)
	lab := extensiontest.NewMachine("lab", e).On(systems.Ubuntu())
	off := extensiontest.NewMachine("off", e).Unplug()
	outcomes := []struct {
		call     string
		outcome  string
		on       *extensiontest.Machine
		args     []string
		exit     int
		answered string
		refused  string
	}{
		{"storage.show", "done", shown, []string{"storage", "show", "--on", "dev"}, 0, `{"machine":"dev","used":4748,"free":24839,"images":0,"rebuilt":[],"unread":[]}` + "\n", ""},
		{"storage.show", "storage.unreadable", off, []string{"storage", "show", "--on", "off"}, 1, "", "storage.unreadable: off: the machine does not answer"},

		{"storage.free", "confirmation.needed", freed, []string{"storage", "free", "--on", "dev"}, 2, "", "confirmation.needed: the caches of the machine, which its tools rebuild at their next run"},
		{"storage.free", "done", freed, []string{"storage", "free", "--on", "dev", "--yes"}, 0, `{"machine":"dev","free":5120}` + "\n", ""},
		{"storage.free", "storage.not-freed", extensiontest.NewMachine("off", e), []string{"storage", "free", "--on", "off", "--yes"}, 1, "", "storage.not-freed: off: exit 127"},
		{"storage.free", "storage.unreadable", extensiontest.NewMachine("mute", e).Answer("", 0, swept...), []string{"storage", "free", "--on", "mute", "--yes"}, 1, "",
			"storage.unreadable: mute: `df` answered exit 127"},

		{"storage.erase", "done", homed(t, e, npmHome), []string{"storage", "erase", "--on", mac, "npm", "--confirm", "npm"}, 0, `{"machine":"This Mac","plugin":"npm","erased":[".npm"]}` + "\n", ""},
		{"storage.erase", "confirmation.needed", homed(t, e, npmHome), []string{"storage", "erase", "--on", mac, "npm"}, 2, "",
			"confirmation.name-needed: what npm keeps in the home, which nothing rebuilds: .npm"},
		{"storage.erase", "storage.no-data", homed(t, e, npmHome), []string{"storage", "erase", "--on", mac, "docker", "--confirm", "docker"}, 2, "", "storage.no-data: docker"},
		{"storage.erase", "storage.linked", linked(t, e), []string{"storage", "erase", "--on", mac, "npm", "--confirm", "npm"}, 2, "", "storage.linked: .npm: system.link: .npm"},
		{"storage.erase", "storage.no-home", extensiontest.NewMachine("dev", e), []string{"storage", "erase", "--on", "dev", "npm", "--confirm", "npm"}, 2, "", "storage.no-home: dev: extension.no-home: dev"},
		{"storage.erase", "storage.not-erased", broken(t, e, npmHome), []string{"storage", "erase", "--on", mac, "npm", "--confirm", "npm"}, 1, "", "storage.not-erased: .npm: the disk is gone"},

		{"storage.move", "done", leaving(t, e, npmHome), []string{"storage", "move", "--on", mac, "npm", "--confirm", "npm"}, 0, `{"machine":"This Mac","plugin":"npm","from":".npm","to":".cache/npm"}` + "\n", ""},
		{"storage.move", "confirmation.needed", leaving(t, e, npmHome), []string{"storage", "move", "--on", mac, "npm"}, 2, "",
			"confirmation.name-needed: the folder npm left in the home, each file copied, checked and only then removed: .npm, to where npm says it keeps it now"},
		{"storage.move", "storage.not-misplaced", homed(t, e, npmHome), []string{"storage", "move", "--on", mac, "npm", "--confirm", "npm"}, 2, "", "storage.not-misplaced: .npm: npm keeps it there"},
		{"storage.move", "storage.linked", linked(t, e), []string{"storage", "move", "--on", mac, "npm", "--confirm", "npm"}, 2, "", "storage.linked: .npm: system.link: .npm"},
		{"storage.move", "storage.no-home", extensiontest.NewMachine("dev", e), []string{"storage", "move", "--on", "dev", "npm", "--confirm", "npm"}, 2, "", "storage.no-home: dev: extension.no-home: dev"},
		{"storage.move", "storage.unsaid", homed(t, e, set(npmHome, "cache/npm")), []string{"storage", "move", "--on", mac, "npm", "--confirm", "npm"}, 1, "", "storage.unsaid: npm: .npmrc sets cache to no path below the home"},
		{"storage.move", "storage.held", leaving(t, e, map[string]string{".npm/_cacache/index": "index", ".cache/npm/_logs/b.log": "kept"}), []string{"storage", "move", "--on", mac, "npm", "--confirm", "npm"}, 2, "", "storage.held: .cache/npm"},
		{"storage.move", "storage.not-moved", brokenLeaving(t, e, npmHome), []string{"storage", "move", "--on", mac, "npm", "--confirm", "npm"}, 1, "", "storage.not-moved: .npm: the disk is gone"},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, refused := o.on.Command(o.args...)
		if exit != o.exit || answered != o.answered || refused != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, refused, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	if len(lab.Ran) != 0 {
		t.Errorf("a machine nobody asked ran %q", lab.Ran)
	}
	for _, bound := range e.Calls {
		meta := bound(nil).Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		if meta.Confirms && !proven[meta.Name+" confirmation.needed"] {
			t.Errorf("%s destroys, and no specification proves it asks first", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}
