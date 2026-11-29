package macos

import (
	"errors"
	"io/fs"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	setupcontract "github.com/jterrazz/studio-station/apps/engine/setup/contract"
)

type nobody struct{}

func (nobody) Read(string, any) error  { return nil }
func (nobody) Write(string, any) error { return nil }

func (m *memory) Readlink(string) (string, error) { return "", fs.ErrInvalid }

func (m *memory) Replace(p string, b []byte, perm fs.FileMode) error { return m.WriteFile(p, b, perm) }

// value: a disk that fills as a file is written: a write in place has
// already cut the file and leaves half of the new text, and a replace,
// which writes beside the file, leaves it as it was.
type fullDisk struct{ *memory }

var errFull = errors.New("no space left on device")

func (f fullDisk) WriteFile(p string, b []byte, _ fs.FileMode) error {
	f.files[p] = append([]byte(nil), b[:len(b)/2]...)
	return errFull
}

func (fullDisk) Replace(string, []byte, fs.FileMode) error { return errFull }

func keyed(t *testing.T, files MacFiles) *Mac {
	t.Helper()
	run := local.Played(func(local.Cmd) (local.Output, error) { return local.Output{}, nil }, "ssh-keygen", "ssh-add")
	return NewMac(run, files, MacOptions{
		Home: "/home/u", Jobs: noJobs{}, Identity: setupcontract.Identity(nobody{}),
		SSHLock: filepath.Join(t.TempDir(), "ssh.lock"),
	})
}

func TestAKeychainStanzaWhoseWriteFailsMidwayLeavesTheOwnersSSHFileAsItWas(t *testing.T) {
	mine := "Host work\n  HostName 10.0.0.9\n  User me\n"
	disk := &memory{files: map[string][]byte{
		"/home/u/.ssh/id_ed25519": []byte("key"), "/home/u/.ssh/id_ed25519.pub": []byte("pub"),
		"/home/u/.ssh/config": []byte(mine),
	}}

	change, err := keyed(t, fullDisk{disk}).applySSHKey(t.Context())

	if !errors.Is(err, errFull) {
		t.Errorf("apply = %v, want the disk's refusal", err)
	}
	if got := string(disk.files["/home/u/.ssh/config"]); got != mine {
		t.Errorf("after the failed write the owner's file holds\n%q\nwant it as it was\n%q", got, mine)
	}
	for _, s := range change.Steps {
		if strings.Contains(s.Detail, "stanza added") {
			t.Errorf("a step says %q of a stanza that was not written", s.Detail)
		}
	}
}

func TestTheKeychainStanzaLandsAfterTheOwnersLines(t *testing.T) {
	mine := "Host work\n  HostName 10.0.0.9\n"
	disk := &memory{files: map[string][]byte{
		"/home/u/.ssh/id_ed25519": []byte("key"), "/home/u/.ssh/id_ed25519.pub": []byte("pub"),
		"/home/u/.ssh/config": []byte(mine),
	}}

	if _, err := keyed(t, disk).applySSHKey(t.Context()); err != nil {
		t.Fatal(err)
	}
	if got := string(disk.files["/home/u/.ssh/config"]); got != mine+sshKeyStanza {
		t.Errorf("the file holds\n%q\nwant the owner's lines, then the stanza", got)
	}
}
