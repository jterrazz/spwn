package openssh

import (
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

const (
	home       = "/home/o"
	configFile = home + "/.ssh/config"
)

type files map[string][]byte

func (f files) ReadFile(p string) ([]byte, error) {
	data, ok := f[p]
	if !ok {
		return nil, fs.ErrNotExist
	}
	return data, nil
}

func (f files) WriteFile(p string, data []byte, _ fs.FileMode) error {
	f[p] = data
	return nil
}

func (f files) Replace(p string, data []byte, perm fs.FileMode) error {
	return f.WriteFile(p, data, perm)
}

func (files) Readlink(string) (string, error) { return "", fs.ErrInvalid }

func (files) MkdirAll(string, fs.FileMode) error { return nil }

func (f files) Remove(p string) error {
	if _, ok := f[p]; !ok {
		return fs.ErrNotExist
	}
	delete(f, p)
	return nil
}

func lock(t *testing.T) string {
	t.Helper()
	return filepath.Join(t.TempDir(), "ssh.lock")
}

func adapter(t *testing.T, f Files) contract.SSHConfig {
	t.Helper()
	return New(f, Options{
		Home: home, KnownHosts: home + "/.local/state/station/known_hosts", Executable: "/bin/station", Lock: lock(t),
	})
}

// value: a disk that fills while a file is written: a write in place has
// already cut the file and leaves half of the new text, and a replace,
// which writes beside the file, leaves it as it was.
type fullDisk struct{ files }

var errFull = errors.New("no space left on device")

func (f fullDisk) WriteFile(p string, data []byte, _ fs.FileMode) error {
	f.files[p] = data[:len(data)/2]
	return errFull
}

func (fullDisk) Replace(string, []byte, fs.FileMode) error { return errFull }

func TestAWriteThatFailsMidwayLeavesTheOwnersFileAsItWas(t *testing.T) {
	disk := files{}
	mine := "Host work\n  HostName 10.0.0.9\n\nHost *\n  AddKeysToAgent yes\n"
	write(t, disk, mine)

	err := adapter(t, fullDisk{disk}).Put(t.Context(), []contract.MachineBlock{{Name: "mac-mini", User: "u"}})

	var refused *contract.SSHConfigError
	if !errors.As(err, &refused) || !errors.Is(err, errFull) || refused.Path != configFile {
		t.Errorf("Put = %v, want the disk's refusal naming %s", err, configFile)
	}
	if got := string(read(t, disk)); got != mine {
		t.Errorf("after the failed write the owner's file holds\n%q\nwant it as it was\n%q", got, mine)
	}
}

func TestABlocksStartLineWithNoEndIsRefusedAndTheOwnersLinesAfterItAreKept(t *testing.T) {
	disk := files{}
	mine := "Host work\n  HostName 10.0.0.9\n\n" + beginMarker("mac-mini") + "\nHost mine\n  HostName 10.0.0.7\n  User me\n"
	write(t, disk, mine)
	c := adapter(t, disk)

	for range 2 {
		err := c.Put(t.Context(), []contract.MachineBlock{{Name: "mac-mini", User: "u"}})
		var refused *contract.SSHConfigError
		if !errors.As(err, &refused) || refused.Path != configFile || !strings.Contains(err.Error(), beginMarker("mac-mini")) {
			t.Fatalf("Put = %v, want it refused, naming %s and the start line", err, configFile)
		}
		if got := string(read(t, disk)); got != mine {
			t.Fatalf("after the refused write the owner's file holds\n%q\nwant it as it was\n%q", got, mine)
		}
	}
}

func TestEveryBlockOfWritersAtOnceSurvivesBesideTheOwnersLines(t *testing.T) {
	dir := t.TempDir()
	mine := "Host work\n  HostName 10.0.0.9\n"
	at := filepath.Join(dir, ".ssh", "config")
	if err := os.MkdirAll(filepath.Dir(at), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(at, []byte(mine), 0o600); err != nil {
		t.Fatal(err)
	}
	onDisk := local.New(nil, nil, io.Discard, io.Discard).FS
	c := New(onDisk, Options{
		Home: dir, KnownHosts: filepath.Join(dir, "state", "known_hosts"), Executable: "/bin/station",
		Lock: filepath.Join(dir, "state", "ssh.lock"),
	})
	const writers = 24
	var all sync.WaitGroup
	failed := make(chan error, writers)
	for i := range writers {
		all.Go(func() {
			failed <- c.Put(t.Context(), []contract.MachineBlock{{Name: fmt.Sprintf("vm-%d", i), User: "u"}})
		})
	}
	all.Wait()
	close(failed)
	for err := range failed {
		if err != nil {
			t.Fatal(err)
		}
	}
	data, err := os.ReadFile(at)
	if err != nil {
		t.Fatal(err)
	}
	if got := managedNames(data); len(got) != writers {
		t.Errorf("%d of %d blocks survive: %v", len(got), writers, got)
	}
	if !strings.HasPrefix(string(data), mine) {
		t.Errorf("the owner's lines are gone from\n%s", data)
	}
	if info, err := onDisk.Stat(at); err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("the file's mode is %v, %v; want 0600 kept", info, err)
	}
}

func read(t *testing.T, f files) []byte {
	t.Helper()
	data, err := f.ReadFile(configFile)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func write(t *testing.T, f files, data string) {
	t.Helper()
	if err := f.WriteFile(configFile, []byte(data), 0o600); err != nil {
		t.Fatal(err)
	}
}

func TestTheOpenSSHConfigKeepsTheContract(t *testing.T) {
	contracttest.SSHConfig(t, func(*testing.T) contracttest.SSHConfigSubject {
		disk := files{}
		return contracttest.SSHConfigSubject{
			Blocks:  adapter(t, disk),
			Managed: func(t *testing.T) []string { return managedNames(read(t, disk)) },
			Foreign: func(t *testing.T, name string) { write(t, disk, "Host "+name+"\n  HostName legacy\n") },
		}
	})
}

func TestTheOwnersOwnLinesComeBackByteForByteOnceStationsBlockGoes(t *testing.T) {
	disk := files{}
	mine := "Host work\n  HostName 10.0.0.9\n\nHost *\n  AddKeysToAgent yes\n"
	write(t, disk, mine)
	c := adapter(t, disk)

	if err := c.Put(t.Context(), []contract.MachineBlock{{Name: "mac-mini", User: "u"}}); err != nil {
		t.Fatal(err)
	}
	if err := c.Put(t.Context(), []contract.MachineBlock{{Name: "mac-mini", User: "agent"}}); err != nil {
		t.Fatal(err)
	}
	if err := c.Remove(t.Context(), "mac-mini"); err != nil {
		t.Fatal(err)
	}

	if got := string(read(t, disk)); got != mine {
		t.Errorf("the owner's file came back as\n%s\nwant\n%s", got, mine)
	}
}

func TestTheFileStationCreatedIsRemovedWithItsLastBlockNeverLeftEmpty(t *testing.T) {
	disk := files{}
	c := adapter(t, disk)

	if err := c.Put(t.Context(), []contract.MachineBlock{{Name: "vm-1", User: "u"}}); err != nil {
		t.Fatal(err)
	}
	if err := c.Remove(t.Context(), "vm-1"); err != nil {
		t.Fatal(err)
	}
	if data, ok := disk[configFile]; ok {
		t.Errorf("the config file stays after its last block went, with %q", data)
	}
	if err := c.Remove(t.Context(), "vm-1"); err != nil {
		t.Fatal(err)
	}
	if _, ok := disk[configFile]; ok {
		t.Error("removing a block from no file created one")
	}
}

func TestABlockOnAMacOffersTheDeviceKeyThroughStationsAgentThenTheOwnersKeyAndNothingElse(t *testing.T) {
	f := files{home + "/.ssh/id_ed25519": []byte("key")}
	c := New(f, Options{
		Home: home, KnownHosts: home + "/.local/state/station/known_hosts", Executable: "/bin/station",
		Agent: home + "/.local/state/station/agent.sock", DeviceKey: home + "/.local/state/station/device-key.pub",
		Lock: lock(t),
	})
	if err := c.Put(context.Background(), []contract.MachineBlock{{Name: "mac-mini"}, {Name: "linux-1", Key: "~/.ssh/agent_key"}}); err != nil {
		t.Fatal(err)
	}
	got := string(read(t, f))
	for _, want := range []string{
		"Host mac-mini\n  HostName mac-mini\n  IdentityAgent ~/.local/state/station/agent.sock\n  IdentityFile \"~/.local/state/station/device-key.pub\"\n  IdentityFile \"~/.ssh/id_ed25519\"\n  IdentitiesOnly yes\n",
		"Host linux-1\n  HostName linux-1\n  IdentityAgent ~/.local/state/station/agent.sock\n  IdentityFile \"~/.local/state/station/device-key.pub\"\n  IdentityFile \"~/.ssh/agent_key\"\n  IdentitiesOnly yes\n",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("the block lacks\n%s\nin\n%s", want, got)
		}
	}
}

func TestABlockOffTheMacNamesNoAgent(t *testing.T) {
	f := files{home + "/.ssh/id_ed25519": []byte("key")}
	if err := adapter(t, f).Put(context.Background(), []contract.MachineBlock{{Name: "mac-mini"}}); err != nil {
		t.Fatal(err)
	}
	got := string(read(t, f))
	if strings.Contains(got, "IdentityAgent") || strings.Contains(got, "device-key") || !strings.Contains(got, "  IdentityFile \"~/.ssh/id_ed25519\"\n  IdentitiesOnly yes\n") {
		t.Errorf("block:\n%s", got)
	}
}

func TestAVMOfThisMacIsReachedThroughTheEnginesPathAsOneShellWord(t *testing.T) {
	for executable, want := range map[string]string{
		"/bin/station": "  ProxyCommand /bin/station machines pipe linux-1\n",
		home + "/Applications/Spwn.app/Contents/MacOS/Spwn Engine": `  ProxyCommand "` + home + `/Applications/Spwn.app/Contents/MacOS/Spwn Engine" machines pipe linux-1` + "\n",
	} {
		f := files{}
		c := New(f, Options{Home: home, KnownHosts: home + "/.local/state/station/known_hosts", Executable: executable, Lock: lock(t)})
		if err := c.Put(context.Background(), []contract.MachineBlock{{Name: "linux-1", Behind: "mac-mini", ThisMac: true}}); err != nil {
			t.Fatal(err)
		}
		if got := string(read(t, f)); !strings.Contains(got, want) {
			t.Errorf("with %s the block lacks\n%s\nin\n%s", executable, want, got)
		}
	}
}

func TestABlockNamesNoDefaultKeyThatIsNotOnThisMac(t *testing.T) {
	f := files{}
	c := New(f, Options{
		Home: home, KnownHosts: home + "/.local/state/station/known_hosts", Executable: "/bin/station",
		Agent: home + "/.local/state/station/agent.sock", DeviceKey: home + "/.local/state/station/device-key.pub",
		Lock: lock(t),
	})
	if err := c.Put(context.Background(), []contract.MachineBlock{{Name: "linux-1", Behind: "mac-mini", ThisMac: true}, {Name: "linux-2", Key: "~/.ssh/agent_key"}}); err != nil {
		t.Fatal(err)
	}
	got := string(read(t, f))
	if strings.Contains(got, "id_ed25519") {
		t.Errorf("a block names a key this Mac lacks:\n%s", got)
	}
	for _, want := range []string{
		"Host linux-1\n  HostName linux-1\n  IdentityAgent ~/.local/state/station/agent.sock\n  IdentityFile \"~/.local/state/station/device-key.pub\"\n  IdentitiesOnly yes\n",
		"Host linux-2\n  HostName linux-2\n  IdentityAgent ~/.local/state/station/agent.sock\n  IdentityFile \"~/.local/state/station/device-key.pub\"\n  IdentityFile \"~/.ssh/agent_key\"\n  IdentitiesOnly yes\n",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("the block lacks\n%s\nin\n%s", want, got)
		}
	}
}

func TestABlockOffTheMacWithNoKeyNamesNoIdentityAtAll(t *testing.T) {
	f := files{}
	if err := adapter(t, f).Put(context.Background(), []contract.MachineBlock{{Name: "mac-mini"}}); err != nil {
		t.Fatal(err)
	}
	if got := string(read(t, f)); strings.Contains(got, "Identity") {
		t.Errorf("block:\n%s", got)
	}
}

func TestAKeySSHConfigWouldReadApartIsNeverWritten(t *testing.T) {
	for _, key := range []string{"~/.ssh/k\n  ProxyCommand touch /tmp/pwn", "~/.ssh/my key", `~/.ssh/k"`, "~/.ssh/k'", "~/.ssh/k#x", "~/.ssh/k%h", `~/.ssh/k\`, "~/.ssh/k\tx"} {
		f := files{}
		err := adapter(t, f).Put(context.Background(), []contract.MachineBlock{{Name: "mac-mini", Key: key}})
		if err == nil || read(t, f) != nil {
			t.Errorf("a block with the key %q = %v and wrote\n%s\nwant it refused", key, err, read(t, f))
		}
	}
}
