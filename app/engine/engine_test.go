package engine

import (
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
)

type closer struct {
	fd     int
	closed bool
}

func (c *closer) Close() error {
	c.closed = true
	return syscall.Close(c.fd)
}

func TestASocketWhosePathIsSwappedAfterItsBindIsRefusedAndRemoved(t *testing.T) {
	home := t.TempDir()
	state := filepath.Join(home, "s")
	aside := filepath.Join(home, "a")
	theirs := filepath.Join(home, "t")
	for _, dir := range []string{state, theirs} {
		if err := os.Mkdir(dir, 0o700); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(theirs, "engine.sock"), []byte("theirs"), 0o600); err != nil {
		t.Fatal(err)
	}
	folder, err := syscall.Open(state, syscall.O_RDONLY|syscall.O_DIRECTORY, 0)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = syscall.Close(folder) })
	p := Process{State: state}
	fd, err := syscall.Socket(syscall.AF_UNIX, syscall.SOCK_STREAM, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := syscall.Bind(fd, &syscall.SockaddrUnix{Name: p.socket()}); err != nil {
		t.Fatal(err)
	}
	listener := &closer{fd: fd}
	if err := os.Rename(state, aside); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(theirs, state); err != nil {
		t.Fatal(err)
	}

	_, refused := p.kept(folder, p.socket(), listener)

	if refused == nil || refused.Mode.Code != Foreign.Code || !strings.HasSuffix(refused.Subject, ": the socket was bound elsewhere") {
		t.Fatalf("a socket whose path leads elsewhere after its bind is refused as foreign, got %v", refused)
	}
	if !listener.closed {
		t.Error("the refused socket is closed")
	}
	if _, err := os.Lstat(filepath.Join(aside, "engine.sock")); !os.IsNotExist(err) {
		t.Errorf("the socket bound in the trusted folder is removed through its descriptor, got %v", err)
	}
	if got, err := os.ReadFile(filepath.Join(theirs, "engine.sock")); err != nil || string(got) != "theirs" {
		t.Errorf("what the swapped link leads to is untouched to the byte, got %q, %v", got, err)
	}
	if to, err := os.Readlink(state); err != nil || to != theirs {
		t.Errorf("the link swapped in is left where it stands, got %q, %v", to, err)
	}
}
