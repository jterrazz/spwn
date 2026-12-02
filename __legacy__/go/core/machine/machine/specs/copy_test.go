package specs_test

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"testing"

	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/application"
	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/specs/fake"
	"spwn.sh/specs/systems/released"
)

// value: the home of this Mac in the proofs: a path no proof reaches, its files a door held in memory.
const (
	macHome = "/proof/someone"
	report  = macHome + "/Documents/report.pdf"
)

// value: two running machines Spwn made and pinned, each with its own home, a stopped one, and one never pinned; the
// home of this Mac holds the released Spwn's whole tree beside the owner's files, a folder of a project among them.
type copying struct {
	copier application.Copier
	homes  map[string]string
	mac    *systemfake.Files
	dialed []string
}

func copier(t *testing.T) *copying {
	t.Helper()
	c := &copying{homes: map[string]string{"build": t.TempDir(), "lab": t.TempDir(), "raw": t.TempDir()}, mac: systemfake.NewFiles()}
	c.homes["far"] = c.homes["lab"]
	for file, content := range released.Tree {
		c.mac.Lay(file, []byte(content), 0o600)
	}
	c.mac.Lay("Documents/report.pdf", []byte("the report\n"), 0o600)
	c.mac.Lay("Projects/site/index.html", []byte("<p>site</p>\n"), 0o600)
	c.mac.Lay("Projects/site/assets/logo.bin", spread(3000), 0o600)
	c.mac.Folder("Projects/site/empty")
	c.mac.Folder("Downloads")
	c.mac.Link("Documents/keys", ".ssh")
	host := fake.New(domain.Machine{Name: "build", State: domain.Running}, domain.Machine{Name: "lab", State: domain.Running}, domain.Machine{Name: "raw", State: domain.Running}, domain.Machine{Name: "far", State: domain.Running}, domain.Machine{Name: "off", State: domain.Stopped})
	guests := gateway.Guests{
		Pinned: func(_ context.Context, name string) (string, error) {
			if name == "raw" {
				return "", nil
			}
			return "SHA256:pinned-" + name, nil
		},
		Dial: func(_ context.Context, name, fingerprint string) (gateway.Shell, error) {
			if fingerprint != "SHA256:pinned-"+name {
				return nil, errors.New("dialed under another print")
			}
			if name == "far" {
				return nil, errors.New("no route to it")
			}
			c.dialed = append(c.dialed, name)
			return fake.Sshd{Home: c.homes[name]}, nil
		},
	}
	c.copier = application.Copier{Machines: application.Machines{Host: host}, Guests: &guests, Home: func(context.Context) (application.Home, error) {
		return application.Home{Path: macHome, Files: c.mac}, nil
	}, Project: macHome + "/Documents"}
	return c
}

// value: bytes of every value, a zero and a line's end among them, that end on no line's end.
func spread(size int) []byte {
	data := make([]byte, size)
	for i := range data {
		data[i] = byte(i * 7)
	}
	return data
}

func (c *copying) copy(source, destination string, overwrite bool) (contract.Copied, error) {
	in := contract.CopyInput{Source: source, Destination: destination}
	if overwrite {
		in.Overwrite = "true"
	}
	return c.copier.Copy(context.Background(), in)
}

func refusedAs(t *testing.T, err error, mode failure.Mode, what string) {
	t.Helper()
	var said *failure.Error
	if !errors.As(err, &said) || said.Mode.Code != mode.Code {
		t.Errorf("%s = %v; want %s", what, err, mode.Code)
	}
}

func holds(t *testing.T, file string, want []byte) {
	t.Helper()
	if read, err := os.ReadFile(file); err != nil || !bytes.Equal(read, want) {
		t.Errorf("%s holds %d bytes, %v; want %d", file, len(read), err, len(want))
	}
}

// invariant: a file of the home goes to a machine, by its path or by a path of the project, into a folder under its
// own name, the machine's `~` being its user's home; a file there is never written over unless the copy is asked to,
// and is then replaced.
func TestACopyToAMachineNeverWritesOverAFileUnlessAsked(t *testing.T) {
	c := copier(t)
	if err := os.Mkdir(filepath.Join(c.homes["build"], "Documents"), 0o700); err != nil {
		t.Fatal(err)
	}
	landed := filepath.Join(c.homes["build"], "Documents", "report.pdf")
	copied, err := c.copy(report, "build:~/Documents/", false)
	if err != nil || copied.Destination != "build:~/Documents/report.pdf" || copied.Bytes != 11 {
		t.Fatalf("copy = %+v, %v; want build:~/Documents/report.pdf, 11 bytes", copied, err)
	}
	holds(t, landed, []byte("the report\n"))
	if err := os.WriteFile(landed, []byte("the owner's own\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	_, err = c.copy("report.pdf", "build:~/Documents/report.pdf", false)
	refusedAs(t, err, contract.Exists, "a copy over a file")
	holds(t, landed, []byte("the owner's own\n"))
	if _, err := c.copy("report.pdf", "build:Documents", true); err != nil {
		t.Fatalf("a copy asked to overwrite = %v", err)
	}
	holds(t, landed, []byte("the report\n"))
}

// invariant: a file of a machine comes to the home byte for byte, whole past one read of the machine's, into a folder
// under its own name; a file there is kept unless the copy is asked to replace it; and it goes from one machine to
// another.
func TestACopyFromAMachineNeverWritesOverAFileUnlessAsked(t *testing.T) {
	c := copier(t)
	big := spread(1<<20 + 77)
	if err := os.WriteFile(filepath.Join(c.homes["build"], "big.bin"), big, 0o600); err != nil {
		t.Fatal(err)
	}
	copied, err := c.copy("build:~/big.bin", macHome+"/Downloads", false)
	if err != nil || copied.Destination != macHome+"/Downloads/big.bin" || copied.Bytes != len(big) {
		t.Fatalf("copy = %+v, %v; want %s/Downloads/big.bin, %d bytes", copied, err, macHome, len(big))
	}
	if read, err := c.mac.Read(context.Background(), "Downloads/big.bin", 4<<20); err != nil || !bytes.Equal(read.Bytes, big) {
		t.Fatalf("the home holds %d bytes, %v; want the %d of the machine", len(read.Bytes), err, len(big))
	}
	_, err = c.copy("build:~/big.bin", report, false)
	refusedAs(t, err, contract.Exists, "a copy over a file of the home")
	if read, _ := c.mac.Read(context.Background(), "Documents/report.pdf", 1<<10); string(read.Bytes) != "the report\n" {
		t.Fatalf("a refused copy wrote %q", read.Bytes)
	}
	if _, err := c.copy("build:~/big.bin", report, true); err != nil {
		t.Fatalf("a copy asked to overwrite = %v", err)
	}
	if _, err := c.copy("build:big.bin", "lab:~/", false); err != nil {
		t.Fatalf("a copy between machines = %v", err)
	}
	holds(t, filepath.Join(c.homes["lab"], "big.bin"), big)
}

// invariant: a folder goes whole, its folders and files byte for byte, from the home to a machine, from a machine to
// another and back to the home, under its own name; one already there is refused unless the copy is asked to replace
// it, and is then replaced whole, never merged; a folder of a machine that holds a link writes nothing in the home.
func TestAFolderIsCopiedWholeAndNeverOverOneUnlessAsked(t *testing.T) {
	c := copier(t)
	copied, err := c.copy(macHome+"/Projects/site", "build:~/", false)
	if err != nil || copied.Destination != "build:~/site" || copied.Bytes != 3012 {
		t.Fatalf("copy = %+v, %v; want build:~/site, 3012 bytes", copied, err)
	}
	site := filepath.Join(c.homes["build"], "site")
	holds(t, filepath.Join(site, "index.html"), []byte("<p>site</p>\n"))
	holds(t, filepath.Join(site, "assets", "logo.bin"), spread(3000))
	if folder, err := os.Stat(filepath.Join(site, "empty")); err != nil || !folder.IsDir() {
		t.Errorf("the empty folder did not go: %v", err)
	}
	_, err = c.copy(macHome+"/Projects/site", "build:~/", false)
	refusedAs(t, err, contract.Exists, "a folder over a folder")
	if err := os.WriteFile(filepath.Join(site, "kept.txt"), []byte("kept\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(site, "index.html"), []byte("changed\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := c.copy(macHome+"/Projects/site", "build:~/", true); err != nil {
		t.Fatalf("a folder replaced = %v", err)
	}
	holds(t, filepath.Join(site, "index.html"), []byte("<p>site</p>\n"))
	if _, err := os.Stat(filepath.Join(site, "kept.txt")); !os.IsNotExist(err) {
		t.Errorf("a folder replaced kept a file of the one there: %v", err)
	}
	if _, err := c.copy("build:~/site", "lab:~/", false); err != nil {
		t.Fatalf("a folder between machines = %v", err)
	}
	holds(t, filepath.Join(c.homes["lab"], "site", "assets", "logo.bin"), spread(3000))
	copied, err = c.copy("lab:site", macHome+"/Downloads", false)
	if err != nil || copied.Destination != macHome+"/Downloads/site" {
		t.Fatalf("copy back = %+v, %v", copied, err)
	}
	for file, want := range map[string][]byte{"Downloads/site/index.html": []byte("<p>site</p>\n"), "Downloads/site/assets/logo.bin": spread(3000)} {
		if read, err := c.mac.Read(context.Background(), file, 1<<20); err != nil || !bytes.Equal(read.Bytes, want) {
			t.Errorf("%s holds %q, %v", file, read.Bytes, err)
		}
	}
	_, err = c.copy("lab:site", macHome+"/Downloads", false)
	refusedAs(t, err, contract.Exists, "a folder over a folder of the home")
	c.mac.Lay("Backups/site/other.txt", []byte("other\n"), 0o600)
	_, err = c.copy("lab:site", macHome+"/Backups", false)
	refusedAs(t, err, contract.Exists, "a folder over a folder of the home that holds none of its files")
	if names := c.mac.Names("Backups/site"); !slices.Equal(names, []string{"other.txt"}) {
		t.Errorf("a refused folder merged into the one there: %v", names)
	}
	if err := os.Symlink("/etc", filepath.Join(c.homes["lab"], "site", "etc")); err != nil {
		t.Fatal(err)
	}
	_, err = c.copy("lab:site", macHome+"/Documents", false)
	refusedAs(t, err, contract.BadPath, "a folder that holds a link")
	if names := c.mac.Names("Documents"); slices.Contains(names, "site") {
		t.Errorf("a refused folder wrote %v", names)
	}
}

// value: the home of this Mac whose trade of two names never happens, as a Mac that loses power at that step.
type stuck struct{ *systemfake.Files }

func (stuck) Exchange(context.Context, string, string) error { return errors.New("the Mac lost power") }

// invariant: asked to overwrite, a copy replaces what is there whole, a file or a folder, on this Mac and on a
// machine alike: a folder over a folder holds nothing of the one there, a file takes a folder's place and a folder a
// file's, and nothing is left beside it. Unasked, the same copies are refused and touch nothing. A copy cut short at
// the trade leaves the folder there whole, and nothing beside it.
func TestAnOverwriteReplacesWhatIsThereWhole(t *testing.T) {
	c := copier(t)
	for file, content := range map[string]string{"site/index.html": "<p>site</p>\n", "site/sub/a.txt": "a\n", "note": "note\n", "box/report.pdf/inner/x": "x\n", "box2/site": "mine\n"} {
		at := filepath.Join(c.homes["build"], file)
		if err := os.MkdirAll(filepath.Dir(at), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	c.mac.Lay("Backups/site/other.txt", []byte("other\n"), 0o600)
	c.mac.Lay("Inbox/note/x", []byte("x\n"), 0o600)
	c.mac.Lay("Shelf/site", []byte("mine\n"), 0o600)
	for _, refused := range [][2]string{{"build:~/site", macHome + "/Backups"}, {"build:~/note", macHome + "/Inbox"}, {"build:~/site", macHome + "/Shelf"}, {report, "build:~/box/"}, {macHome + "/Projects/site", "build:~/box2/"}} {
		_, err := c.copy(refused[0], refused[1], false)
		refusedAs(t, err, contract.Exists, refused[0]+" to "+refused[1]+" unasked")
	}
	for folder, want := range map[string][]string{"Backups/site": {"other.txt"}, "Inbox/note": {"x"}, "Shelf": {"site"}} {
		if got := c.mac.Names(folder); !slices.Equal(got, want) {
			t.Errorf("%s holds %v after a refused copy; want %v", folder, got, want)
		}
	}
	holds(t, filepath.Join(c.homes["build"], "box2", "site"), []byte("mine\n"))
	holds(t, filepath.Join(c.homes["build"], "box", "report.pdf", "inner", "x"), []byte("x\n"))
	for _, asked := range [][2]string{{"build:~/site", macHome + "/Backups"}, {"build:~/note", macHome + "/Inbox"}, {"build:~/site", macHome + "/Shelf"}, {report, "build:~/box/"}, {macHome + "/Projects/site", "build:~/box2/"}} {
		if _, err := c.copy(asked[0], asked[1], true); err != nil {
			t.Errorf("%s to %s asked to overwrite = %v", asked[0], asked[1], err)
		}
	}
	for folder, want := range map[string][]string{"Backups": {"site"}, "Backups/site": {"index.html", "sub"}, "Inbox": {"note"}, "Shelf": {"site"}, "Shelf/site": {"index.html", "sub"}} {
		if got := c.mac.Names(folder); !slices.Equal(got, want) {
			t.Errorf("%s holds %v; want %v", folder, got, want)
		}
	}
	if read, err := c.mac.Read(context.Background(), "Inbox/note", 1<<10); err != nil || string(read.Bytes) != "note\n" {
		t.Errorf("Inbox/note = %q, %v; want the file that replaced the folder", read.Bytes, err)
	}
	holds(t, filepath.Join(c.homes["build"], "box", "report.pdf"), []byte("the report\n"))
	holds(t, filepath.Join(c.homes["build"], "box2", "site", "index.html"), []byte("<p>site</p>\n"))
	if names, _ := os.ReadDir(filepath.Join(c.homes["build"], "box2")); len(names) != 1 {
		t.Errorf("the guest's box2 holds %v; want site alone", names)
	}
	c.mac.Lay("Archive/site/other.txt", []byte("other\n"), 0o600)
	c.copier.Home = func(context.Context) (application.Home, error) {
		return application.Home{Path: macHome, Files: stuck{c.mac}}, nil
	}
	if _, err := c.copy("build:~/site", macHome+"/Archive", true); err == nil {
		t.Fatal("a copy cut short at the trade answered no error")
	}
	if got := c.mac.Names("Archive"); !slices.Equal(got, []string{"site"}) {
		t.Errorf("Archive holds %v after a copy cut short; want site alone", got)
	}
	if got := c.mac.Names("Archive/site"); !slices.Equal(got, []string{"other.txt"}) {
		t.Errorf("Archive/site holds %v after a copy cut short; want the folder there whole", got)
	}
}

// invariant: a copy reaches this Mac only below the home, never the home whole, a link, nor a folder hidden or
// Library at its top, where keys and the files of each Spwn live; the released Spwn's tree is neither read nor
// written. A machine is reached only running, pinned, and made by the engine's own fleet.
func TestACopyIsRefusedOutsideWhatItMayReach(t *testing.T) {
	c := copier(t)
	before := map[string]string{}
	for file := range released.Tree {
		read, err := c.mac.Read(context.Background(), file, 1<<20)
		if err != nil {
			t.Fatalf("%s: %v", file, err)
		}
		before[file] = string(read.Bytes)
	}
	if err := os.WriteFile(filepath.Join(c.homes["build"], "note"), []byte("note\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, refusal := range []struct {
		source, destination string
		mode                failure.Mode
	}{
		{macHome + "/.ssh/config", "build:~/", contract.BadPath},
		{macHome + "/.local/state/" + released.Leaf + "/vault.json", "build:~/", contract.BadPath},
		{macHome + "/.tart/vms/dev/config.json", "build:~/", contract.BadPath},
		{macHome + "/library/x", "build:~/", contract.BadPath},
		{macHome + "/Documents/keys/config", "build:~/", contract.BadPath},
		{macHome + "/Documents", "build:~/", contract.BadPath},
		{macHome, "build:~/", contract.BadPath},
		{"/etc/passwd", "build:~/", contract.BadPath},
		{"../../etc/passwd", "build:~/", contract.BadPath},
		{"build:~/note", macHome + "/.zshrc", contract.BadPath},
		{"build:~/note", macHome + "/.config/" + released.Leaf + "/preferences.json", contract.BadPath},
		{"build:~/note", macHome + "/Library/note", contract.BadPath},
		{"build:~", macHome + "/Downloads", contract.BadPath},
		{report, macHome + "/Downloads/", contract.BadPath},
		{report, "off:~/", contract.NotRunning},
		{report, "raw:~/", contract.Unpinned},
		{report, "ghost:~/", contract.NoMachine},
		{"build:~/none", macHome + "/Downloads/", contract.BadPath},
	} {
		_, err := c.copy(refusal.source, refusal.destination, true)
		refusedAs(t, err, refusal.mode, refusal.source+" to "+refusal.destination)
	}
	for file, content := range before {
		if read, err := c.mac.Read(context.Background(), file, 1<<20); err != nil || string(read.Bytes) != content {
			t.Errorf("%s of the released tree changed: %q, %v", file, read.Bytes, err)
		}
	}
	if slices.Contains(c.dialed, "raw") || slices.Contains(c.dialed, "off") {
		t.Errorf("dialed %v; want no machine unpinned or stopped dialed", c.dialed)
	}
	released := application.Copier{Machines: application.Machines{Host: fake.New(domain.Machine{Name: "build", State: domain.Running})}}
	_, err := released.Copy(context.Background(), contract.CopyInput{Source: "build:~/note", Destination: macHome + "/Downloads/"})
	refusedAs(t, err, contract.Released, "a copy on the released Spwn's fleet")
}
