package specs_test

import (
	"context"
	"errors"
	"runtime"
	"strings"
	"testing"

	systemcontract "spwn.sh/core/engine/system/contract"
	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/hypervisor"
	"spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/hypervisor/internal/infrastructure/tart"
)

// value: the first bytes of a program of each system the engine runs on, and of a script.
var (
	macho  = []byte{0xcf, 0xfa, 0xed, 0xfe}
	elf    = []byte{0x7f, 'E', 'L', 'F'}
	script = []byte("#!/b")
)

func here() []byte {
	if runtime.GOOS == "darwin" {
		return macho
	}
	return elf
}

// value: a computer on which Homebrew installed `tart` at its place on Apple silicon, a program of this system that
// only its owner, the engine's account, can change.
func homebrewed() systemfake.Installs {
	return systemfake.Installs{binary: {Path: binary, Owner: systemcontract.Self, Permissions: 0o755, Head: here()}}
}

func codeOf(err error) string {
	var known *failure.Error
	if errors.As(err, &known) {
		return string(known.Mode.Code)
	}
	return ""
}

// invariant: a `tart` on the PATH, as the released Spwn's script that forces TART_HOME to its own folder of machines,
// is never run: with no `tart` where Homebrew installs it, nothing is composed and nothing runs; with one, every run is
// of that one, by its absolute path, and the one on the PATH is never asked.
func TestTartIsNeverLookedForOnAPath(t *testing.T) {
	shim := "/proof/someone/.local/bin/tart"
	runner := &systemfake.Runner{Programs: map[string]systemfake.Program{shim: {Says: "[]"}, binary: {Says: "[]"}}}
	if _, err := hypervisor.Tart(context.Background(), runner, systemfake.Installs{}, data); codeOf(err) != string(contract.TartMissing.Code) {
		t.Fatalf("Tart with nothing Homebrew installed = %v; want %s", err, string(contract.TartMissing.Code))
	}
	if asked := runner.Asked(); len(asked) != 0 {
		t.Fatalf("asked %v with no tart installed; want nothing run", asked)
	}
	technology, err := tart.New(runner, data, binary)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := technology.Guests(context.Background()); err != nil {
		t.Fatalf("Guests = %v; want the tart Homebrew installed asked", err)
	}
	for _, command := range runner.Asked() {
		if command.Program != binary || strings.Contains(strings.Join(command.Env, " "), "/.local/bin") {
			t.Errorf("ran %s handed %v; want %s alone, handed no folder of an account", command.Program, command.Env, binary)
		}
	}
	if _, err := tart.New(runner, data, "tart"); codeOf(err) != string(contract.TartUntrusted.Code) {
		t.Fatalf("New with a bare name = %v; want %s", err, string(contract.TartUntrusted.Code))
	}
}

// invariant: the first place that holds a file is the one, its links followed: it is taken only when it is a program
// of the system it runs on, owned by root or by the engine's account, and writable by no one else; anything else is
// refused, and the places after it are never read.
func TestOnlyAProgramOfTheSystemThatOnlyItsOwnerCanChangeIsTart(t *testing.T) {
	const first, second = "/opt/homebrew/bin/tart", "/usr/local/bin/tart"
	cellar := "/opt/homebrew/Cellar/tart/2.30.0/bin/tart"
	trusted := systemcontract.Installed{Path: cellar, Owner: systemcontract.Self, Permissions: 0o755, Head: macho}
	with := func(change func(*systemcontract.Installed)) systemfake.Installs {
		installed := trusted
		change(&installed)
		return systemfake.Installs{first: installed, second: {Path: second, Owner: systemcontract.Root, Permissions: 0o755, Head: macho}}
	}
	for _, c := range []struct {
		name     string
		on       string
		installs systemfake.Installs
		want     string
	}{
		{"a Mach-O program of the engine's account, through its link", "darwin", with(func(*systemcontract.Installed) {}), cellar},
		{"one of root", "darwin", with(func(i *systemcontract.Installed) { i.Owner = systemcontract.Root }), cellar},
		{"a universal program", "darwin", with(func(i *systemcontract.Installed) { i.Head = []byte{0xca, 0xfe, 0xba, 0xbe} }), cellar},
		{"an ELF program on Linux", "linux", with(func(i *systemcontract.Installed) { i.Head = elf }), cellar},
		{"nothing at the first place, a program at the second", "darwin", systemfake.Installs{second: {Path: second, Owner: systemcontract.Root, Permissions: 0o755, Head: macho}}, second},
		{"a script at the Homebrew place", "darwin", with(func(i *systemcontract.Installed) { i.Head = script }), string(contract.TartUntrusted.Code)},
		{"a script whose first line is short", "darwin", with(func(i *systemcontract.Installed) { i.Head = []byte("#!") }), string(contract.TartUntrusted.Code)},
		{"a program of another system", "darwin", with(func(i *systemcontract.Installed) { i.Head = elf }), string(contract.TartUntrusted.Code)},
		{"a Mach-O on Linux", "linux", with(func(*systemcontract.Installed) {}), string(contract.TartUntrusted.Code)},
		{"an empty file", "darwin", with(func(i *systemcontract.Installed) { i.Head = nil }), string(contract.TartUntrusted.Code)},
		{"one its group can write", "darwin", with(func(i *systemcontract.Installed) { i.Permissions = 0o775 }), string(contract.TartUntrusted.Code)},
		{"one anyone can write", "darwin", with(func(i *systemcontract.Installed) { i.Permissions = 0o757 }), string(contract.TartUntrusted.Code)},
		{"one of another account", "darwin", with(func(i *systemcontract.Installed) { i.Owner = systemcontract.Other }), string(contract.TartUntrusted.Code)},
		{"one no one can run", "darwin", with(func(i *systemcontract.Installed) { i.Permissions = 0o644 }), string(contract.TartUntrusted.Code)},
		{"nothing installed", "darwin", systemfake.Installs{}, string(contract.TartMissing.Code)},
	} {
		got, err := tart.Find(context.Background(), c.installs, c.on, []string{first, second})
		if err != nil {
			got = codeOf(err)
		}
		if got != c.want {
			t.Errorf("%s: Find = %q, %v; want %q", c.name, got, err, c.want)
		}
	}
}
