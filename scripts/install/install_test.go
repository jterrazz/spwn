package install_test

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

const archive = "spwn-next_darwin_arm64.tar.gz"

// value: a Mac in a folder of the proof: a home of its own with the released Spwn's two links in `~/.local/bin`,
// the programs `uname`, `id` and `curl` it answers with, and a release page whose files lie in a folder, served by that
// `curl` alone; nothing is fetched, and nothing of the real home is reached.
type mac struct {
	home, page, bin string
	env             []string
}

func newMac(t *testing.T, system, user string) mac {
	t.Helper()
	m := mac{home: t.TempDir(), page: t.TempDir(), bin: t.TempDir()}
	for name, body := range map[string]string{
		"uname": `case "$1" in -s) echo ` + system + ` ;; -m) echo arm64 ;; esac`,
		"id":    `echo ` + user,
		"curl": `for word in "$@"; do last="$word"; done
while [ $# -gt 0 ]; do [ "$1" = --output ] && out="$2"; shift; done
[ -f "$PAGE/$(basename "$last")" ] || exit 22
cp "$PAGE/$(basename "$last")" "$out"`,
	} {
		lay(t, filepath.Join(m.bin, name), "#!/bin/sh\n"+body+"\n", 0o755)
	}
	if err := os.MkdirAll(filepath.Join(m.home, ".local", "bin"), 0o755); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"station", "tart"} {
		if err := os.Symlink(filepath.Join(m.home, ".spwn", "bin", name), filepath.Join(m.home, ".local", "bin", name)); err != nil {
			t.Fatal(err)
		}
	}
	m.env = []string{"HOME=" + m.home, "PATH=" + m.bin + ":/usr/bin:/bin", "TMPDIR=" + t.TempDir(), "PAGE=" + m.page}
	return m
}

func lay(t *testing.T, name, body string, mode os.FileMode) {
	t.Helper()
	if err := os.WriteFile(name, []byte(body), mode); err != nil {
		t.Fatal(err)
	}
}

// value: a release on the page: the archive of the app, whose program answers its hello, and the sums it names.
func (m mac) release(t *testing.T, sum string) {
	t.Helper()
	var packed bytes.Buffer
	zipped := gzip.NewWriter(&packed)
	written := tar.NewWriter(zipped)
	body := "#!/bin/sh\necho 1.2.3\n"
	for _, entry := range []tar.Header{
		{Name: "Contents/", Typeflag: tar.TypeDir, Mode: 0o755},
		{Name: "Contents/Resources/", Typeflag: tar.TypeDir, Mode: 0o755},
		{Name: "Contents/Resources/bin/", Typeflag: tar.TypeDir, Mode: 0o755},
		{Name: "Contents/Resources/bin/spwn-next", Typeflag: tar.TypeReg, Mode: 0o755, Size: int64(len(body))},
	} {
		if err := written.WriteHeader(&entry); err != nil {
			t.Fatal(err)
		}
		if entry.Typeflag == tar.TypeReg {
			if _, err := written.Write([]byte(body)); err != nil {
				t.Fatal(err)
			}
		}
	}
	if written.Close() != nil || zipped.Close() != nil {
		t.Fatal("the archive was not written")
	}
	if sum == "" {
		named := sha256.Sum256(packed.Bytes())
		sum = hex.EncodeToString(named[:])
	}
	lay(t, filepath.Join(m.page, archive), packed.String(), 0o644)
	lay(t, filepath.Join(m.page, "checksums.txt"), sum+"  "+archive+"\n"+strings.Repeat("0", 64)+"  spwn-next_darwin_amd64.tar.gz\n", 0o644)
}

func (m mac) install(t *testing.T) (int, string) {
	t.Helper()
	run := exec.Command("/bin/sh", "install.sh")
	run.Env = m.env
	said, _ := run.CombinedOutput()
	return run.ProcessState.ExitCode(), string(said)
}

func (m mac) names(t *testing.T, folder string) []string {
	t.Helper()
	entries, _ := os.ReadDir(filepath.Join(m.home, folder))
	var names []string
	for _, entry := range entries {
		names = append(names, entry.Name())
	}
	return names
}

// invariant: the installer puts the app in `~/Applications` and one link to its program in `~/.local/bin`, beside the
// released Spwn's links, which it leaves as they were.
func TestTheInstallerPutsTheAppAndOneLinkInTheHome(t *testing.T) {
	m := newMac(t, "Darwin", "501")
	m.release(t, "")
	if exit, said := m.install(t); exit != 0 {
		t.Fatalf("exit %d: %s", exit, said)
	}
	apps, _ := filepath.EvalSymlinks(filepath.Join(m.home, "Applications"))
	if target, err := os.Readlink(filepath.Join(m.home, ".local", "bin", "spwn-next")); err != nil || target != filepath.Join(apps, "Spwn Next.app", "Contents", "Resources", "bin", "spwn-next") {
		t.Errorf("the link holds %q, %v", target, err)
	}
	if names := m.names(t, "Applications"); !slices.Equal(names, []string{"Spwn Next.app"}) {
		t.Errorf("the apps are %v", names)
	}
	for _, name := range []string{"station", "tart"} {
		if target, err := os.Readlink(filepath.Join(m.home, ".local", "bin", name)); err != nil || target != filepath.Join(m.home, ".spwn", "bin", name) {
			t.Errorf("%s holds %q, %v", name, target, err)
		}
	}
}

// invariant: an archive whose sum is not the one its page names, a name already taken where the link goes, a system
// that is no Mac, and a run with sudo are each refused, and leave no app and no link behind.
func TestTheInstallerRefusesAndLeavesNothing(t *testing.T) {
	for _, c := range []struct {
		does         string
		system, user string
		sum          string
		taken        bool
		says         string
	}{
		{"an archive of another sum", "Darwin", "501", strings.Repeat("1", 64), false, "is not what the release page names"},
		{"a file at the name of the link", "Darwin", "501", "", true, "not yours to replace"},
		{"a system that is no Mac", "Linux", "501", "", false, "runs on macOS alone"},
		{"a run with sudo", "Darwin", "0", "", false, "never with sudo"},
	} {
		m := newMac(t, c.system, c.user)
		m.release(t, c.sum)
		if c.taken {
			lay(t, filepath.Join(m.home, ".local", "bin", "spwn-next"), "theirs", 0o755)
		}
		exit, said := m.install(t)
		if exit == 0 || !strings.Contains(said, c.says) {
			t.Errorf("%s: exit %d: %s", c.does, exit, said)
		}
		if names := m.names(t, "Applications"); len(names) != 0 {
			t.Errorf("%s: the apps are %v", c.does, names)
		}
		want := []string{"station", "tart"}
		if c.taken {
			want = []string{"spwn-next", "station", "tart"}
		}
		if names := m.names(t, ".local/bin"); !slices.Equal(names, want) {
			t.Errorf("%s: the commands are %v", c.does, names)
		}
		if c.taken {
			if data, _ := os.ReadFile(filepath.Join(m.home, ".local", "bin", "spwn-next")); string(data) != "theirs" {
				t.Errorf("the file at the link's name holds %q", data)
			}
		}
	}
}
