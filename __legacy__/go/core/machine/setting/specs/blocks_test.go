package specs_test

import (
	"context"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	systemcontract "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/setting"
	"spwn.sh/core/machine/setting/specs/fake"
	"spwn.sh/core/plugin"
	"spwn.sh/specs/systems/released"
)

// value: a setting of the proofs that is lines of a file: the value, kept as a block of `.motd`.
var motd = plugin.Effect{
	Name:    "motd",
	Summary: "The words the machine greets with.",
	Blocks: func(value string) ([]plugin.Block, error) {
		return []plugin.Block{{File: ".motd", Mode: 0o600, Comment: "#", Lines: []string{value}}}, nil
	},
}

// value: a setting of the proofs that keeps one public key, as the store's authorized-key does, written here so the
// core's proof names no plugin of the store.
var key = plugin.Effect{
	Name:    "key",
	Summary: "The one key that signs in.",
	Blocks: func(value string) ([]plugin.Block, error) {
		return []plugin.Block{{File: ".ssh/authorized_keys", Mode: 0o600, Comment: "#", Lines: []string{value}}}, nil
	},
}

// value: a home of its own for each machine named, seeded with the files given, each read and written through the
// door of the files; any other machine's home has no door.
func homed(t *testing.T, seeds map[string]map[string]string) func(context.Context, extension.Machine) (systemcontract.Files, error) {
	t.Helper()
	homes := map[string]string{}
	for machine, files := range seeds {
		homes[machine] = seed(t, files)
	}
	return func(_ context.Context, machine extension.Machine) (systemcontract.Files, error) {
		home, found := homes[machine.Name()]
		if !found {
			return nil, errors.New("no door reaches this home")
		}
		return contracttest.Door(home)
	}
}

func seed(t *testing.T, files map[string]string) string {
	t.Helper()
	home := t.TempDir()
	for name, content := range files {
		at := filepath.Join(home, name)
		if err := os.MkdirAll(filepath.Dir(at), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return home
}

// value: a public key of the kind ed25519 as `ssh-keygen` writes it, its body made of the byte given.
func public(b byte) string {
	kind := "ssh-ed25519"
	body := binary.BigEndian.AppendUint32(nil, uint32(len(kind)))
	body = append(body, kind...)
	body = binary.BigEndian.AppendUint32(body, 32)
	body = append(body, slices.Repeat([]byte{b}, 32)...)
	return kind + " " + base64.StdEncoding.EncodeToString(body) + " owner@mac"
}

func tree(t *testing.T, home string) map[string]string {
	t.Helper()
	held := map[string]string{}
	err := filepath.WalkDir(home, func(at string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		read, err := os.ReadFile(at)
		held[strings.TrimPrefix(at, home+"/")] = info.Mode().String() + " " + string(read)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return held
}

// invariant: a key is a block of the owner's `authorized_keys`, and the only bytes Spwn writes there: the owner's lines
// before and after the block it wrote are the same bytes once it holds another key, and once it is taken back the file
// is his file again, byte for byte, with the mode he gave it.
func TestTheOwnersLinesAroundTheBlockStayTheSameBytes(t *testing.T) {
	before := "# the owner's own keys\n" + public(1) + "\n"
	after := "# added by hand, later\n" + public(2) + "\n"
	block := func(b byte) string {
		return "# >>> spwn setting key >>>\n" + public(b) + "\n# <<< spwn setting key <<<\n"
	}
	home := seed(t, map[string]string{".ssh/authorized_keys": before + block(3) + after})
	store := fake.New()
	if err := store.Set("dev", "key", public(3)); err != nil {
		t.Fatal(err)
	}
	door := func(context.Context, extension.Machine) (systemcontract.Files, error) { return contracttest.Door(home) }
	dev := extensiontest.NewMachine("dev", setting.Over(store, store, door, []plugin.Effect{key}))
	file := filepath.Join(home, ".ssh/authorized_keys")

	if exit, _, refused := dev.Command("settings", "set", "--on", "dev", "key", public(4)); exit != 0 {
		t.Fatalf("set: exit %d: %s", exit, refused)
	}
	if got, _ := os.ReadFile(file); string(got) != before+block(4)+after {
		t.Errorf("set: the file holds\n%s\nwant\n%s", got, before+block(4)+after)
	}
	if exit, _, refused := dev.Command("settings", "unset", "--on", "dev", "key", "--yes"); exit != 0 {
		t.Fatalf("unset: exit %d: %s", exit, refused)
	}
	got, _ := os.ReadFile(file)
	info, err := os.Stat(file)
	if string(got) != before+after || err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("unset: the file holds, %v, %v:\n%s\nwant\n%s", info.Mode(), err, got, before+after)
	}
}

// invariant: a file a block makes is its user's alone, in a folder no other may write; a folder others may write is
// refused by the door and nothing is written; a block the owner edited is left and said when it is taken back.
func TestAKeyIsWrittenClosedAndOnlyThroughTheDoor(t *testing.T) {
	fresh, loose := t.TempDir(), seed(t, map[string]string{".ssh/known_hosts": "dev ssh-ed25519 AAAA\n"})
	if err := os.Chmod(filepath.Join(loose, ".ssh"), 0o777); err != nil {
		t.Fatal(err)
	}
	homes := map[string]string{"dev": fresh, "lab": loose}
	door := func(_ context.Context, machine extension.Machine) (systemcontract.Files, error) {
		return contracttest.Door(homes[machine.Name()])
	}
	store := fake.New()
	kept := setting.Over(store, store, door, []plugin.Effect{key})
	dev, lab := extensiontest.NewMachine("dev", kept), extensiontest.NewMachine("lab", kept)

	if exit, _, refused := dev.Command("settings", "set", "--on", "dev", "key", public(5)); exit != 0 {
		t.Fatalf("set: exit %d: %s", exit, refused)
	}
	if file, err := os.Stat(filepath.Join(fresh, ".ssh/authorized_keys")); err != nil || file.Mode().Perm() != 0o600 {
		t.Errorf("the file made: %v, %v", file, err)
	}
	if folder, err := os.Stat(filepath.Join(fresh, ".ssh")); err != nil || folder.Mode().Perm()&0o022 != 0 {
		t.Errorf("the folder made: %v, %v", folder.Mode(), err)
	}
	seen := tree(t, loose)
	if exit, _, refused := lab.Command("settings", "set", "--on", "lab", "key", public(5)); exit != 1 || !strings.HasPrefix(refused, "settings.not-applied: key: .ssh/authorized_keys: ") {
		t.Errorf("a folder others may write: exit %d: %s", exit, refused)
	}
	if !maps.Equal(seen, tree(t, loose)) {
		t.Errorf("a refused key wrote in the home: %v", tree(t, loose))
	}
	if _, set, _ := store.Get("lab", "key"); set {
		t.Error("a refused key was kept")
	}

	file := filepath.Join(fresh, ".ssh/authorized_keys")
	edited, _ := os.ReadFile(file)
	if err := os.WriteFile(file, []byte(strings.Replace(string(edited), "owner@mac", "edited@mac", 1)), 0o600); err != nil {
		t.Fatal(err)
	}
	exit, answered, refused := dev.Command("settings", "unset", "--on", "dev", "key", "--yes")
	if want := `{"machine":"dev","name":"key","effect":"leave the block of .ssh/authorized_keys, which the owner edited"}` + "\n"; exit != 0 || answered != want {
		t.Errorf("unset over an edited block: exit %d\n%s%s", exit, answered, refused)
	}
	if after, _ := os.ReadFile(file); !strings.Contains(string(after), "edited@mac") {
		t.Errorf("the owner's edited block was taken: %s", after)
	}
}

// value: a store that reads, and refuses to keep a value while it is told to.
type refusing struct {
	*fake.Store
	refuses bool
}

func (r *refusing) Set(machine, name, value string) error {
	if r.refuses {
		return errFull
	}
	return r.Store.Set(machine, name, value)
}

// invariant: a block is never left unrecorded: a value whose record cannot be kept puts the file back byte for byte,
// and the next set, once the store keeps it, writes the block as on a file that never held one.
func TestABlockWhoseValueIsNotKeptIsTakenBack(t *testing.T) {
	his := "# the owner's greeting\nhello\n"
	home := seed(t, map[string]string{".motd": his})
	door := func(context.Context, extension.Machine) (systemcontract.Files, error) { return contracttest.Door(home) }
	store := &refusing{Store: fake.New(), refuses: true}
	dev := extensiontest.NewMachine("dev", setting.Over(store, store, door, []plugin.Effect{motd}))
	file := filepath.Join(home, ".motd")

	exit, _, refused := dev.Command("settings", "set", "--on", "dev", "motd", "hi")
	if got, _ := os.ReadFile(file); exit != 1 || refused != "settings.store-failed: motd: the disk is full" || string(got) != his {
		t.Errorf("a value not kept: exit %d: %s\nthe file holds\n%q", exit, refused, got)
	}
	store.refuses = false
	exit, _, refused = dev.Command("settings", "set", "--on", "dev", "motd", "hi")
	if got, _ := os.ReadFile(file); exit != 0 || string(got) != his+"# >>> spwn setting motd >>>\nhi\n# <<< spwn setting motd <<<\n" {
		t.Errorf("the retry: exit %d: %s\nthe file holds\n%q", exit, refused, got)
	}
}

// invariant: before Spwn Next replaces the released Spwn on this Mac, no setting that changes files touches its home:
// in a home seeded with the released Spwn's whole tree, the owner's configuration of git and his keys, a setting by
// steps and one by blocks are refused on this Mac, and every file is the same bytes with the same mode.
func TestThisMacsHomeIsUntouchedBeforeTheSwap(t *testing.T) {
	files := maps.Clone(released.Tree)
	files[".gitconfig"] = "[user]\n\tname = Owner\n"
	files[".ssh/authorized_keys"] = public(6) + "\n"
	home := seed(t, files)
	seen := tree(t, home)
	door := func(context.Context, extension.Machine) (systemcontract.Files, error) { return contracttest.Door(home) }
	store := fake.New()
	mac := extensiontest.NewMachine(extension.ThisMac, setting.Over(store, store, door, []plugin.Effect{wallpaper, key}))
	for _, args := range [][]string{{"wallpaper", "blue"}, {"key", public(7)}} {
		exit, _, refused := mac.Command(append([]string{"settings", "set", "--on", extension.ThisMac}, args...)...)
		if exit != 2 || refused != "settings.not-here-yet: "+args[0] {
			t.Errorf("%s on this Mac: exit %d: %s", args[0], exit, refused)
		}
	}
	if len(mac.Ran) > 0 {
		t.Errorf("this Mac ran %v", mac.Ran)
	}
	if after := tree(t, home); !maps.Equal(seen, after) {
		t.Errorf("this Mac's home changed")
	}
}
