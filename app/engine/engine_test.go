package engine

import (
	"os"
	"path/filepath"
	"slices"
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

// value: a trusted folder held by its descriptor, the folder of another program's state beside it, and the names
// each is reached by: the state, where the folder stands until a link is swapped in, and the place it is moved aside.
type ground struct {
	p      Process
	folder int
	aside  string
	theirs string
}

// invariant: a folder that holds an engine's socket is made in `/tmp` resolved and removed when the proof ends, never
// in the temporary folder of the test: on macOS that path is long enough to put the socket past the 104 bytes its path
// may hold.
func short(t *testing.T) string {
	t.Helper()
	root, err := filepath.EvalSymlinks("/tmp")
	if err != nil {
		t.Fatal(err)
	}
	folder, err := os.MkdirTemp(root, "e")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(folder) })
	return folder
}

func grounded(t *testing.T) ground {
	t.Helper()
	home := short(t)
	g := ground{p: Process{State: filepath.Join(home, "s")}, aside: filepath.Join(home, "a"), theirs: filepath.Join(home, "t")}
	for _, dir := range []string{g.p.State, g.theirs} {
		if err := os.Mkdir(dir, 0o700); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(g.theirs, "log"), []byte("theirs"), 0o600); err != nil {
		t.Fatal(err)
	}
	folder, err := syscall.Open(g.p.State, syscall.O_RDONLY|syscall.O_DIRECTORY, 0)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = syscall.Close(folder) })
	g.folder = folder
	return g
}

func (g ground) swapped(t *testing.T) {
	t.Helper()
	if err := os.Rename(g.p.State, g.aside); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(g.theirs, g.p.State); err != nil {
		t.Fatal(err)
	}
}

func (g ground) refusedAndLeft(t *testing.T, refused interface{ Error() string }) {
	t.Helper()
	if refused == nil || !strings.HasPrefix(refused.Error(), string(Foreign.Code)+": ") || !strings.HasSuffix(refused.Error(), ": the socket was bound elsewhere") {
		t.Fatalf("a socket whose path leads elsewhere is refused as foreign, got %v", refused)
	}
	if _, err := os.Lstat(filepath.Join(g.aside, "engine.sock")); !os.IsNotExist(err) {
		t.Errorf("no socket is left in the trusted folder, got %v", err)
	}
	entries, err := os.ReadDir(g.theirs)
	names := []string{}
	for _, entry := range entries {
		names = append(names, entry.Name())
	}
	if err != nil || !slices.Equal(names, []string{"log"}) {
		t.Errorf("nothing lands in the folder the swapped link leads to, got %v, %v", names, err)
	}
	if got, err := os.ReadFile(filepath.Join(g.theirs, "log")); err != nil || string(got) != "theirs" {
		t.Errorf("what the swapped link leads to is untouched to the byte, got %q, %v", got, err)
	}
	if to, err := os.Readlink(g.p.State); err != nil || to != g.theirs {
		t.Errorf("the link swapped in is left where it stands, got %q, %v", to, err)
	}
}

func TestASocketWhosePathIsSwappedAfterItsBindIsRefusedAndRemoved(t *testing.T) {
	g := grounded(t)
	fd, err := syscall.Socket(syscall.AF_UNIX, syscall.SOCK_STREAM, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := syscall.Bind(fd, &syscall.SockaddrUnix{Name: g.p.socket()}); err != nil {
		t.Fatal(err)
	}
	listener := &closer{fd: fd}
	g.swapped(t)

	_, refused := g.p.kept(g.folder, listener)

	if refused == nil {
		t.Fatal("a socket whose path leads elsewhere after its bind is refused")
	}
	g.refusedAndLeft(t, refused)
	if !listener.closed {
		t.Error("the refused socket is closed")
	}
}

func TestALinkSwappedInBeforeTheBindLandsNothingInAnothersFolder(t *testing.T) {
	g := grounded(t)
	t.Chdir(filepath.Dir(g.p.State))
	if err := syscall.Fchdir(g.folder); err != nil {
		t.Fatal(err)
	}
	g.swapped(t)

	listener, _, refused := g.p.bound(g.folder)

	if listener != nil {
		_ = listener.Close()
	}
	if refused == nil {
		t.Fatal("a socket whose path leads elsewhere at its bind is refused")
	}
	g.refusedAndLeft(t, refused)
}

func TestARefusedBindLeavesNoPidInTheLock(t *testing.T) {
	g := grounded(t)
	t.Chdir(filepath.Dir(g.p.State))
	if err := syscall.Fchdir(g.folder); err != nil {
		t.Fatal(err)
	}
	lock, err := os.OpenFile("engine.lock", os.O_RDWR|os.O_CREATE, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = lock.Close() })
	g.swapped(t)

	listener, _, refused := g.p.opened(g.folder, lock)

	if listener != nil {
		_ = listener.Close()
	}
	if refused == nil {
		t.Fatal("an engine whose socket is refused at its bind is refused")
	}
	if got, err := os.ReadFile(filepath.Join(g.aside, "engine.lock")); err != nil || len(got) != 0 {
		t.Errorf("a refused engine writes no pid in the lock, got %q, %v", got, err)
	}
}
