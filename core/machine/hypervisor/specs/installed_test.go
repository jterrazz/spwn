package specs_test

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"path"
	"runtime"
	"slices"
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

// value: the engine's own `tart` as the door reads it at its place: a program of this system that only its owner, the
// engine's account, can change, one file of one folder.
func ownTart() systemcontract.Installed {
	return systemcontract.Installed{
		Path: binary, Owner: systemcontract.Self, Permissions: 0o755, Head: here(),
		File: systemcontract.Identity{Device: 1, Inode: 42}, Folder: systemcontract.Identity{Device: 1, Inode: 41},
		FolderOwner: systemcontract.Self, FolderPermissions: 0o755,
	}
}

// value: a computer on which the engine's own `tart` is in its folder of data.
func owned() systemfake.Installs {
	return systemfake.Installs{binary: ownTart()}
}

// value: the bytes of the engine's own `tart` as a proof holds them, and the names of the program and of its sum in
// the engine's folder of data.
const (
	program = "tart/tart.app/Contents/MacOS/tart"
	sumName = "tart/tart.sum"
)

// value: the files of a computer on which the engine's own `tart` was placed by an install: the program, and the sum
// of its bytes recorded beside it.
func sealed(bytes []byte) *systemfake.Files {
	files := systemfake.NewFiles()
	files.Lay(program, bytes, 0o755)
	summed := sha256.Sum256(bytes)
	files.Lay(sumName, []byte(hex.EncodeToString(summed[:])), 0o600)
	return files
}

func codeOf(err error) string {
	var known *failure.Error
	if errors.As(err, &known) {
		return string(known.Mode.Code)
	}
	return ""
}

// invariant: a `tart` on the PATH, as the released Spwn's script that forces TART_HOME to its own folder of machines,
// is never run, and neither is one Homebrew installed: with no `tart` of the engine's own, nothing is
// composed and nothing runs; with one, every run is of that one, by its absolute path inside the engine's own folder of
// data.
func TestTartIsNeverLookedForOnAPath(t *testing.T) {
	shim, homebrew := "/proof/someone/.local/bin/tart", "/opt/homebrew/bin/tart"
	runner := &systemfake.Runner{Programs: map[string]systemfake.Program{shim: {Says: "[]"}, homebrew: {Says: "[]"}, binary: {Says: "[]"}}}
	installed := ownTart()
	installed.Path = homebrew
	if _, err := hypervisor.Tart(context.Background(), runner, systemfake.Installs{homebrew: installed}, systemfake.NewFiles(), data); codeOf(err) != string(contract.Unplaced.Code) {
		t.Fatalf("Tart with only a tart of Homebrew, and no release fetched = %v; want %s", err, string(contract.Unplaced.Code))
	}
	for _, command := range runner.Asked() {
		if command.Program != "/usr/bin/curl" {
			t.Fatalf("ran %s with no tart of the engine's own; want only the fetch of its release", command.Program)
		}
	}
	runner = &systemfake.Runner{Programs: runner.Programs}
	technology, err := hypervisor.Tart(context.Background(), runner, owned(), sealed(macho), data)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := technology.Guests(context.Background()); err != nil {
		t.Fatalf("Guests = %v; want the engine's own tart asked", err)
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

func archived(t *testing.T, program []byte) []byte {
	t.Helper()
	var packed bytes.Buffer
	zipped := gzip.NewWriter(&packed)
	written := tar.NewWriter(zipped)
	for _, folder := range []string{"tart.app/", "tart.app/Contents/", "tart.app/Contents/MacOS/"} {
		if err := written.WriteHeader(&tar.Header{Name: folder, Typeflag: tar.TypeDir, Mode: 0o755}); err != nil {
			t.Fatal(err)
		}
	}
	if err := written.WriteHeader(&tar.Header{Name: "tart.app/Contents/MacOS/tart", Typeflag: tar.TypeReg, Mode: 0o755, Size: int64(len(program))}); err != nil {
		t.Fatal(err)
	}
	if _, err := written.Write(program); err != nil {
		t.Fatal(err)
	}
	if err := written.Close(); err != nil {
		t.Fatal(err)
	}
	if err := zipped.Close(); err != nil {
		t.Fatal(err)
	}
	return packed.Bytes()
}

// invariant: the engine's own `tart` is placed from the release this build pins alone: fetched by the system's own
// `curl` over https alone, handed the PATH of the system's folders and nothing else, its bytes held to the pinned sum,
// and unpacked into the folder `tart` of the engine's folder of data. Bytes of another sum, or a fetch that fails,
// place nothing.
func TestTheEnginesOwnTartIsPlacedFromItsPinnedReleaseAlone(t *testing.T) {
	if tart.Pinned.Sum != "a95dda214b5f676298430d665a8174992e6b300dd20c653385b60481ae819ddf" || !strings.HasSuffix(tart.Pinned.URL, "/2.42.0/tart.tar.gz") {
		t.Fatalf("the pinned release is %v; want 2.42.0, the release the model of tart answers as", tart.Pinned)
	}
	archive := archived(t, macho)
	summed := sha256.Sum256(archive)
	release := tart.Release{URL: "https://example.test/tart.tar.gz", Sum: hex.EncodeToString(summed[:])}
	for _, c := range []struct {
		name    string
		fetched systemfake.Program
		release tart.Release
		want    string
	}{
		{"the pinned bytes", systemfake.Program{Says: string(archive)}, release, ""},
		{"bytes of another sum", systemfake.Program{Says: string(archive) + "\n"}, release, string(contract.Unplaced.Code)},
		{"a fetch that fails", systemfake.Program{Exits: 22, Fails: "curl: (22) The requested URL returned error: 404"}, release, string(contract.Unplaced.Code)},
	} {
		runner := &systemfake.Runner{Programs: map[string]systemfake.Program{"/usr/bin/curl": c.fetched}}
		files := systemfake.NewFiles()
		err := tart.Install(context.Background(), runner, files, c.release)
		if codeOf(err) != c.want || (c.want == "" && err != nil) {
			t.Errorf("%s: Install = %v; want %q", c.name, err, c.want)
		}
		_, mode, there, _ := files.Holds("tart/tart.app/Contents/MacOS/tart")
		if there != (c.want == "") || (there && mode&0o111 == 0) {
			t.Errorf("%s: the program placed = %v, mode %o; want it placed and runnable only from the pinned bytes", c.name, there, mode)
		}
		for _, asked := range runner.Asked() {
			if !slices.Equal(asked.Env, []string{"PATH=/usr/bin:/bin:/usr/sbin:/sbin"}) || !slices.Contains(asked.Args, "=https") || asked.Args[len(asked.Args)-1] != release.URL {
				t.Errorf("%s: fetched with %v handed %v; want https alone, the release's address, and no variable of the engine", c.name, asked.Args, asked.Env)
			}
		}
	}
}

// invariant: a guest made is said of the system `tart` wrote in its configuration, where `tart` writes it in the
// engine's own folder of guests; a system this build does not run, or none written, is a failure and never a guess,
// and the guest the clone made is deleted, so a make that fails leaves no guest.
func TestAGuestMadeIsOfTheSystemTartWroteForIt(t *testing.T) {
	for _, c := range []struct {
		written string
		want    contract.System
	}{
		{`{"os":"darwin"}`, contract.MacOS},
		{`{"os":"linux"}`, contract.Linux},
		{`{"os":"windows"}`, ""},
		{``, ""},
	} {
		files := systemfake.NewFiles()
		files.Folder(path.Dir(configured("dev")))
		if c.written != "" {
			files.Lay(configured("dev"), []byte(c.written), 0o644)
		}
		runner := &systemfake.Runner{Programs: map[string]systemfake.Program{binary: {Answers: none}}}
		technology, err := tart.New(runner, data, binary)
		if err != nil {
			t.Fatal(err)
		}
		made, err := technology.Reads(files).Create(context.Background(), "dev", "base")
		if made.System != c.want || (c.want == "") != (err != nil) {
			t.Errorf("Create with %q written = %v, %v; want %q", c.written, made, err, c.want)
		}
		want := [][]string{listing, {"clone", "base", "dev"}, {"set", "dev", "--random-mac"}}
		if c.want == "" {
			want = append(want, []string{"delete", "dev"})
		}
		ran := [][]string{}
		for _, asked := range runner.Asked() {
			ran = append(ran, asked.Args)
		}
		if !slices.EqualFunc(ran, want, slices.Equal) {
			t.Errorf("Create with %q written ran %q; want %q: a guest whose system is not read is deleted", c.written, ran, want)
		}
	}
}

// invariant: the engine's own `tart` is the file at its place, no link: it is taken only when it is a program of the
// system it runs on, owned by the engine's account, never by root or another, and writable by no one else;
// anything else is refused, and nothing there is missing.
func TestOnlyAProgramOfTheSystemThatOnlyTheEnginesAccountCanChangeIsTart(t *testing.T) {
	if place := tart.Place(data); place != binary {
		t.Fatalf("Place(%s) = %s; want %s, as the released Spwn keeps its own", data, place, binary)
	}
	with := func(change func(*systemcontract.Installed)) systemfake.Installs {
		installed := ownTart()
		installed.Head = macho
		change(&installed)
		return systemfake.Installs{binary: installed}
	}
	for _, c := range []struct {
		name     string
		on       string
		installs systemfake.Installs
		want     string
	}{
		{"a Mach-O program of the engine's account", "darwin", with(func(*systemcontract.Installed) {}), binary},
		{"a universal program", "darwin", with(func(i *systemcontract.Installed) { i.Head = []byte{0xca, 0xfe, 0xba, 0xbe} }), binary},
		{"an ELF program on Linux", "linux", with(func(i *systemcontract.Installed) { i.Head = elf }), binary},
		{"one of root", "darwin", with(func(i *systemcontract.Installed) { i.Owner = systemcontract.Root }), string(contract.TartUntrusted.Code)},
		{"a link to a program elsewhere", "darwin", with(func(i *systemcontract.Installed) { i.Path = "/opt/homebrew/Cellar/tart/2.30.0/bin/tart" }), string(contract.TartUntrusted.Code)},
		{"a script at the place", "darwin", with(func(i *systemcontract.Installed) { i.Head = script }), string(contract.TartUntrusted.Code)},
		{"a script whose first line is short", "darwin", with(func(i *systemcontract.Installed) { i.Head = []byte("#!") }), string(contract.TartUntrusted.Code)},
		{"a program of another system", "darwin", with(func(i *systemcontract.Installed) { i.Head = elf }), string(contract.TartUntrusted.Code)},
		{"a Mach-O on Linux", "linux", with(func(*systemcontract.Installed) {}), string(contract.TartUntrusted.Code)},
		{"an empty file", "darwin", with(func(i *systemcontract.Installed) { i.Head = nil }), string(contract.TartUntrusted.Code)},
		{"one its group can write", "darwin", with(func(i *systemcontract.Installed) { i.Permissions = 0o775 }), string(contract.TartUntrusted.Code)},
		{"one anyone can write", "darwin", with(func(i *systemcontract.Installed) { i.Permissions = 0o757 }), string(contract.TartUntrusted.Code)},
		{"one of another account", "darwin", with(func(i *systemcontract.Installed) { i.Owner = systemcontract.Other }), string(contract.TartUntrusted.Code)},
		{"one no one can run", "darwin", with(func(i *systemcontract.Installed) { i.Permissions = 0o644 }), string(contract.TartUntrusted.Code)},
		{"one in a folder of root", "darwin", with(func(i *systemcontract.Installed) { i.FolderOwner = systemcontract.Root }), string(contract.TartUntrusted.Code)},
		{"one in a folder of another account", "darwin", with(func(i *systemcontract.Installed) { i.FolderOwner = systemcontract.Other }), string(contract.TartUntrusted.Code)},
		{"one in a folder its group can write", "darwin", with(func(i *systemcontract.Installed) { i.FolderPermissions = 0o775 }), string(contract.TartUntrusted.Code)},
		{"one in a folder anyone can write", "darwin", with(func(i *systemcontract.Installed) { i.FolderPermissions = 0o757 }), string(contract.TartUntrusted.Code)},
		{"nothing installed", "darwin", systemfake.Installs{}, string(contract.TartMissing.Code)},
	} {
		found, err := tart.Find(context.Background(), c.installs, c.on, binary)
		got := found.Path
		if err != nil {
			got = codeOf(err)
		}
		if got != c.want {
			t.Errorf("%s: Find = %q, %v; want %q", c.name, got, err, c.want)
		}
	}
}

// invariant: every run of the engine's own `tart` is held to the file the engine read: the file, or its folder,
// replaced since, by device or inode, or the file made writable by others or taken away, or its bytes changed in
// place from the sum recorded at install, refuses the run before it is made, and nothing is run.
func TestEveryRunOfTheEnginesOwnTartIsOfTheFileItRead(t *testing.T) {
	for _, c := range []struct {
		name   string
		change func(systemfake.Installs, *systemfake.Files)
		want   string
	}{
		{"the file replaced", func(i systemfake.Installs, _ *systemfake.Files) { now := i[binary]; now.File.Inode++; i[binary] = now }, string(contract.TartUntrusted.Code)},
		{"the file on another device", func(i systemfake.Installs, _ *systemfake.Files) { now := i[binary]; now.File.Device++; i[binary] = now }, string(contract.TartUntrusted.Code)},
		{"its folder replaced", func(i systemfake.Installs, _ *systemfake.Files) {
			now := i[binary]
			now.Folder.Inode++
			i[binary] = now
		}, string(contract.TartUntrusted.Code)},
		{"the file made writable by its group", func(i systemfake.Installs, _ *systemfake.Files) {
			now := i[binary]
			now.Permissions = 0o775
			i[binary] = now
		}, string(contract.TartUntrusted.Code)},
		{"its folder made writable by its group", func(i systemfake.Installs, _ *systemfake.Files) {
			now := i[binary]
			now.FolderPermissions = 0o775
			i[binary] = now
		}, string(contract.TartUntrusted.Code)},
		{"the file taken away", func(i systemfake.Installs, _ *systemfake.Files) { delete(i, binary) }, string(contract.TartMissing.Code)},
		{"its bytes changed in place", func(_ systemfake.Installs, f *systemfake.Files) { f.Lay(program, append(macho, 0x01), 0o755) }, string(contract.TartUntrusted.Code)},
	} {
		installs, files := owned(), sealed(macho)
		runner := &systemfake.Runner{Programs: map[string]systemfake.Program{binary: {Says: "[]"}}}
		technology, err := tart.Own(context.Background(), runner, installs, files, data)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := technology.Guests(context.Background()); err != nil {
			t.Fatalf("%s: Guests before the change = %v; want the file the engine read run", c.name, err)
		}
		c.change(installs, files)
		if _, err := technology.Guests(context.Background()); codeOf(err) != c.want {
			t.Errorf("%s: Guests = %v; want %s", c.name, err, c.want)
		}
		if err := technology.Stop(context.Background(), "dev"); codeOf(err) != c.want {
			t.Errorf("%s: Stop = %v; want %s", c.name, err, c.want)
		}
		if asked := runner.Asked(); len(asked) != 1 {
			t.Errorf("%s: ran %v; want the one run before the change", c.name, systemfake.Words(asked))
		}
	}
}
