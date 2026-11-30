package specs_test

import (
	"bufio"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"spwn.sh/specs/systems/released"
)

// value: what opens the engine, as Spwn Next starts it.
var engine = []string{"internal", "engine"}

// value: the place of an engine in a home made for the proof, which the home alone sets: the root of state under
// it, the folder of the program's state in that root, its socket and its lock, and the folder of the program's data
// with the folder of its machines inside it.
type place struct {
	home, root, state, socket, lock, data, machines string
}

func placed(t *testing.T) place {
	t.Helper()
	home := homed(t)
	root := filepath.Join(home, ".local", "state")
	state := filepath.Join(root, "spwn-next")
	data := filepath.Join(home, ".local", "share", "spwn-next")
	return place{home: home, root: root, state: state, socket: filepath.Join(state, "engine.sock"), lock: filepath.Join(state, "engine.lock"),
		data: data, machines: filepath.Join(data, "vms")}
}

func answers(socket string) bool {
	conn, err := net.DialTimeout("unix", socket, 200*time.Millisecond)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

func (p place) answers() bool { return answers(p.socket) }

func (p place) opened(t *testing.T) {
	t.Helper()
	if !soon(10*time.Second, p.answers) {
		t.Fatalf("the engine never answered on %s", p.socket)
	}
}

// value: the pid the engine wrote in its lock, the one that holds the socket.
func (p place) pid(t *testing.T) int {
	t.Helper()
	raw, err := os.ReadFile(p.lock)
	if err != nil {
		t.Fatal(err)
	}
	pid, err := strconv.Atoi(strings.TrimSpace(string(raw)))
	if err != nil {
		t.Fatalf("the lock holds no pid: %q", raw)
	}
	return pid
}

// value: whether the process of that pid is gone, its socket removed and its lock free, within the time given.
func (p place) gone(pid int, limit time.Duration) bool {
	return soon(limit, func() bool {
		_, statErr := os.Stat(p.socket)
		return errors.Is(syscall.Kill(pid, 0), syscall.ESRCH) && errors.Is(statErr, os.ErrNotExist) && p.free()
	})
}

func (p place) free() bool {
	file, err := os.OpenFile(p.lock, os.O_RDWR, 0)
	if err != nil {
		return errors.Is(err, os.ErrNotExist)
	}
	defer file.Close()
	if err := syscall.Flock(int(file.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil {
		return false
	}
	_ = syscall.Flock(int(file.Fd()), syscall.LOCK_UN)
	return true
}

// value: an end of the run of the engine within two seconds, or its kill, said.
func ended(t *testing.T, pid int, closed func() (int, string)) (int, string) {
	t.Helper()
	type end struct {
		exit   int
		stderr string
	}
	done := make(chan end, 1)
	go func() {
		exit, stderr := closed()
		done <- end{exit, stderr}
	}()
	select {
	case e := <-done:
		return e.exit, e.stderr
	case <-time.After(2 * time.Second):
		_ = syscall.Kill(pid, syscall.SIGKILL)
		<-done
		t.Fatal("the engine outlived the end of its stdin by two seconds")
		return 0, ""
	}
}

// invariant: the engine dies with Spwn Next, by any death: the process that holds the write end of its stdin killed
// with no word closes the pipe, and the engine is gone within two seconds, its socket removed and its lock free.
func TestTheEngineDiesWithItsParent(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	read, write, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	holding := make(chan struct{})
	go func() {
		defer close(holding)
		told(t, "/bin/sh", t.TempDir(), p.home, write, []string{"-c", `echo $$ > "$HOME/holder"; exec sleep 30`})
	}()
	holder := 0
	if !soon(10*time.Second, func() bool {
		raw, _ := os.ReadFile(filepath.Join(p.home, "holder"))
		holder, err = strconv.Atoi(strings.TrimSpace(string(raw)))
		return err == nil
	}) {
		t.Fatal("the holder of the pipe never said its pid")
	}
	_ = write.Close()
	running := make(chan int, 1)
	go func() {
		defer read.Close()
		exit, _, _ := told(t, binary, t.TempDir(), p.home, read, engine)
		running <- exit
	}()
	p.opened(t)
	pid := p.pid(t)
	if err := syscall.Kill(holder, syscall.SIGKILL); err != nil {
		t.Fatal(err)
	}
	<-holding
	if !p.gone(pid, 2*time.Second) {
		_ = syscall.Kill(pid, syscall.SIGKILL)
		<-running
		t.Fatalf("the engine %d outlived the holder of its stdin by two seconds", pid)
	}
	if exit := <-running; exit != 0 {
		t.Fatalf("the engine ended with %d at the death of the holder of its stdin, want 0", exit)
	}
}

// invariant: the end of its stdin ends the engine while its parent lives on: the parent closes the pipe, and the
// engine is gone within two seconds, cleanly, its socket removed and its lock free.
func TestTheEngineEndsWithItsStdin(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine)
		return exit, stderr
	})
	p.opened(t)
	pid := p.pid(t)
	if exit, stderr := ended(t, pid, closed); exit != 0 {
		t.Fatalf("the engine did not end cleanly at the end of its stdin: exit %d\n%s", exit, stderr)
	}
	if !p.gone(pid, 2*time.Second) {
		t.Fatal("the engine left its socket or its lock behind")
	}
}

// invariant: SIGTERM, what Spwn Next sends at quit, ends the engine as the end of its stdin does, its stdin still
// held.
func TestTheEngineEndsOnTerm(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine)
		return exit, stderr
	})
	p.opened(t)
	pid := p.pid(t)
	if err := syscall.Kill(pid, syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	if !p.gone(pid, 2*time.Second) {
		_ = syscall.Kill(pid, syscall.SIGKILL)
		t.Fatal("the engine outlived SIGTERM by two seconds, or left its socket or its lock behind")
	}
	if exit, stderr := closed(); exit != 0 {
		t.Fatalf("the engine did not end cleanly on SIGTERM: exit %d\n%s", exit, stderr)
	}
}

// invariant: a second engine on the same place is refused the lock: it names the pid that holds the socket and
// exits as refused, before any effect; the first keeps its socket, the same file, and keeps answering.
func TestASecondEngineIsRefusedTheSocket(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine)
		return exit, stderr
	})
	p.opened(t)
	before, err := os.Stat(p.socket)
	if err != nil {
		t.Fatal(err)
	}
	exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, strings.NewReader(""), engine)
	want := "another engine answers on this socket: " + p.socket + ": pid " + strconv.Itoa(p.pid(t)) + "\n  repair: quit the Spwn Next that holds it, or wait for it to end, then open it again\n"
	if exit != 2 || stdout != "" || stderr != want {
		t.Fatalf("the second engine:\n exit %d, want 2\n stdout %q\n stderr %q\n   want %q", exit, stdout, stderr, want)
	}
	untouched(t, p.socket, before)
}

// value: a socket another program answers on, which no engine of this tree holds the lock of.
func listening(t *testing.T, socket string) os.FileInfo {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(socket), 0o700); err != nil {
		t.Fatal(err)
	}
	listener, err := net.Listen("unix", socket)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = listener.Close() })
	go func() {
		for {
			conn, err := listener.Accept()
			if err != nil {
				return
			}
			_ = conn.Close()
		}
	}()
	info, err := os.Stat(socket)
	if err != nil {
		t.Fatal(err)
	}
	return info
}

// value: a socket left at the place given by a listener that ended without removing it, which nothing answers on.
func abandoned(t *testing.T, socket string) {
	t.Helper()
	listener, err := net.Listen("unix", socket)
	if err != nil {
		t.Fatal(err)
	}
	listener.(*net.UnixListener).SetUnlinkOnClose(false)
	_ = listener.Close()
}

func untouched(t *testing.T, socket string, before os.FileInfo) {
	t.Helper()
	after, err := os.Stat(socket)
	if err != nil {
		t.Fatalf("the socket that answered is gone: %v", err)
	}
	if !os.SameFile(before, after) || !answers(socket) {
		t.Fatal("the socket that answered was replaced or no longer answers")
	}
}

// value: what the engine says when its socket is not in a folder of its own, and when it has no place to answer on.
const (
	foreign  = "a folder the engine works in is not spwn-next's own: %s\n  repair: move aside what stands at that place, then open Spwn again: the engine makes its own folder there\n"
	unplaced = "the engine has no place to answer on%s\n  repair: set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again\n"
)

// value: the released Spwn's folder of state laid under the root of state of the place, as the released Spwn keeps
// it under the root the system gives it.
func (p place) theirs(t *testing.T) string {
	t.Helper()
	return laid(t, filepath.Join(p.root, released.Leaf))
}

func same(was, now entry) bool {
	return now.mode == was.mode && now.sum == was.sum && now.changed.Equal(was.changed)
}

// value: what a refused engine moved in its home: a path taken before that is gone or changed, a new path but the
// folder of its state and its lock, or a pid written in that lock.
func (p place) left(t *testing.T, before map[string]entry) []string {
	t.Helper()
	after := inventory(t, p.home)
	var v []string
	for name, was := range before {
		if now, kept := after[name]; !kept || !same(was, now) {
			v = append(v, name+": the refused engine removed or changed it")
		}
	}
	for name := range after {
		if _, taken := before[name]; !taken && !slices.Contains([]string{p.state, p.lock}, filepath.Join(p.home, name)) {
			v = append(v, name+": written by the refused engine")
		}
	}
	if info, err := os.Lstat(p.lock); err == nil && info.Mode().IsRegular() {
		if raw, _ := os.ReadFile(p.lock); len(raw) != 0 {
			v = append(v, fmt.Sprintf("the refused engine wrote %q in its lock", raw))
		}
	}
	slices.Sort(v)
	return v
}

// invariant: a socket that answers at the engine's place, with no engine holding the lock, is another's: the engine
// is refused before any effect, and that socket stays the same file and keeps answering; the released Spwn's state
// keeps every byte, and the lock holds no pid.
func TestASocketThatAnswersIsNeverTaken(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	p.theirs(t)
	answering := listening(t, p.socket)
	before := inventory(t, p.home)
	exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, strings.NewReader(""), engine)
	want := "another engine answers on this socket: " + p.socket + "\n  repair: quit the Spwn Next that holds it, or wait for it to end, then open it again\n"
	if exit != 2 || stdout != "" || stderr != want {
		t.Fatalf("the engine beside a live socket:\n exit %d, want 2\n stdout %q\n stderr %q\n   want %q", exit, stdout, stderr, want)
	}
	untouched(t, p.socket, answering)
	for _, finding := range p.left(t, before) {
		t.Error(finding)
	}
}

// invariant: what lies at the socket's place and is no socket is never removed: a file or a folder there refuses
// the engine, which leaves it, and the released Spwn's state, as they were, and writes no pid in its lock.
func TestWhatIsNoSocketIsLeft(t *testing.T) {
	binary := build(t, root)
	for _, c := range []struct {
		does string
		lay  func(socket string) error
	}{
		{"a file", func(socket string) error { return os.WriteFile(socket, []byte("mine\n"), 0o600) }},
		{"a folder", func(socket string) error {
			if err := os.Mkdir(socket, 0o700); err != nil {
				return err
			}
			return os.WriteFile(filepath.Join(socket, "mine"), []byte("mine\n"), 0o600)
		}},
	} {
		t.Run(c.does, func(t *testing.T) {
			p := placed(t)
			p.theirs(t)
			if err := os.MkdirAll(p.state, 0o700); err != nil {
				t.Fatal(err)
			}
			if err := c.lay(p.socket); err != nil {
				t.Fatal(err)
			}
			before := inventory(t, p.home)
			exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, strings.NewReader(""), engine)
			want := fmt.Sprintf(unplaced, ": "+p.socket+": not a socket")
			if exit != 1 || stdout != "" || stderr != want {
				t.Fatalf("the engine on %s at its socket:\n exit %d, want 1\n stdout %q\n stderr %q\n   want %q", c.does, exit, stdout, stderr, want)
			}
			for _, finding := range p.left(t, before) {
				t.Error(finding)
			}
		})
	}
}

// value: the released Spwn's folder of state laid at the place given, and the place.
func laid(t *testing.T, theirs string) string {
	t.Helper()
	for name, content := range released.Tree {
		rest, in := strings.CutPrefix(name, filepath.Join(".local/state", released.Leaf)+"/")
		if !in {
			continue
		}
		at := filepath.Join(theirs, rest)
		if err := os.MkdirAll(filepath.Dir(at), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return theirs
}

// value: the root of state of the place made a link to a folder elsewhere in the home, the released Spwn's state laid
// in that folder or as that folder.
func (p place) rootLinked(t *testing.T, toTheirs bool) {
	t.Helper()
	elsewhere := filepath.Join(p.home, "elsewhere")
	theirs := laid(t, filepath.Join(elsewhere, released.Leaf))
	if err := os.Mkdir(filepath.Join(theirs, "spwn-next"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Dir(p.root), 0o700); err != nil {
		t.Fatal(err)
	}
	to := elsewhere
	if toTheirs {
		to = theirs
	}
	if err := os.Symlink(to, p.root); err != nil {
		t.Fatal(err)
	}
}

func (p place) folder(t *testing.T, mode os.FileMode) {
	t.Helper()
	if err := os.MkdirAll(p.state, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(p.state, mode); err != nil {
		t.Fatal(err)
	}
}

// invariant: the engine's folders are its own by what they are, never by their names: the folder of its state that is
// a link, a file, or a folder not its owner's alone at 0700, a root of state that is a link, into the released Spwn's
// state or beside it with a `spwn-next` made inside it, a lock that is a link or a hard link to the released Spwn's
// lock, and a folder of its data or of its machines that is a link or not its owner's alone at 0700 each refuse it
// before any effect, and every path of the home stays as it was to the byte.
func TestAFolderOfAnothers(t *testing.T) {
	binary := build(t, root)
	for _, c := range []struct {
		name, does string
		lay        func(t *testing.T, p place) (subject string)
	}{
		{"state", "the folder of its state, a link to the released Spwn's", func(t *testing.T, p place) string {
			if err := os.Symlink(p.theirs(t), p.state); err != nil {
				t.Fatal(err)
			}
			return p.state + ": a link, or no folder"
		}},
		{"file", "the folder of its state, a file", func(t *testing.T, p place) string {
			p.theirs(t)
			if err := os.WriteFile(p.state, []byte("mine\n"), 0o600); err != nil {
				t.Fatal(err)
			}
			return p.state + ": a link, or no folder"
		}},
		{"beside", "the root of state, a link to the folder the released Spwn's state is in, a spwn-next inside that state", func(t *testing.T, p place) string {
			p.rootLinked(t, false)
			return p.state + ": " + p.root + " is not a folder"
		}},
		{"into", "the root of state, a link to the released Spwn's state, a spwn-next inside it", func(t *testing.T, p place) string {
			p.rootLinked(t, true)
			return p.state + ": " + p.root + " is not a folder"
		}},
		{"lock", "its lock, a link to the released Spwn's", func(t *testing.T, p place) string {
			theirs := p.theirs(t)
			p.folder(t, 0o700)
			if err := os.Symlink(filepath.Join(theirs, "engine.lock"), p.lock); err != nil {
				t.Fatal(err)
			}
			return p.state + ": engine.lock is a link"
		}},
		{"hard", "its lock, a hard link to the released Spwn's", func(t *testing.T, p place) string {
			theirs := p.theirs(t)
			p.folder(t, 0o700)
			if err := os.Link(filepath.Join(theirs, "engine.lock"), p.lock); err != nil {
				t.Fatal(err)
			}
			return p.state + ": engine.lock is not a lock of its own"
		}},
		{"open", "the folder of its state, open to others at 0755", func(t *testing.T, p place) string {
			p.theirs(t)
			p.folder(t, 0o755)
			return p.state + ": not yours alone with mode 0700"
		}},
		{"group", "the folder of its state, open to its group at 0710", func(t *testing.T, p place) string {
			p.theirs(t)
			p.folder(t, 0o710)
			return p.state + ": not yours alone with mode 0700"
		}},
		{"machines", "the folder of its machines, a link to a folder of machines elsewhere", func(t *testing.T, p place) string {
			theirs := filepath.Join(p.home, "machines")
			if err := os.MkdirAll(filepath.Join(theirs, "dev"), 0o700); err != nil {
				t.Fatal(err)
			}
			if err := os.MkdirAll(p.data, 0o700); err != nil {
				t.Fatal(err)
			}
			if err := os.Symlink(theirs, p.machines); err != nil {
				t.Fatal(err)
			}
			return p.data + ": vms is a link, or no folder"
		}},
		{"data", "the folder of its data, a link to a folder elsewhere", func(t *testing.T, p place) string {
			theirs := filepath.Join(p.home, "data")
			if err := os.MkdirAll(filepath.Join(theirs, "vms"), 0o700); err != nil {
				t.Fatal(err)
			}
			if err := os.MkdirAll(filepath.Dir(p.data), 0o700); err != nil {
				t.Fatal(err)
			}
			if err := os.Symlink(theirs, p.data); err != nil {
				t.Fatal(err)
			}
			return p.data + ": a link, or no folder"
		}},
		{"shared", "the folder of its machines, open to others at 0755", func(t *testing.T, p place) string {
			if err := os.MkdirAll(p.machines, 0o700); err != nil {
				t.Fatal(err)
			}
			if err := os.Chmod(p.machines, 0o755); err != nil {
				t.Fatal(err)
			}
			return p.data + ": vms is not yours alone with mode 0700"
		}},
	} {
		t.Run(c.name, func(t *testing.T) {
			p := placed(t)
			subject := c.lay(t, p)
			before := inventory(t, p.home)
			exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, strings.NewReader(""), engine)
			if want := fmt.Sprintf(foreign, subject); exit != 2 || stdout != "" || stderr != want {
				t.Fatalf("the engine with %s:\n exit %d, want 2\n stdout %q\n stderr %q\n   want %q", c.does, exit, stdout, stderr, want)
			}
			unchanged(t, before, inventory(t, p.home))
		})
	}
}

// invariant: no place of the engine comes from outside but the home: a variable that once named its socket, and the
// root of state the system may name, are ignored, and the engine opens in `.local/state/spwn-next` under the home,
// writing nothing where they lead.
func TestNoPlaceComesFromOutside(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	theirs := p.theirs(t)
	elsewhere := filepath.Join(theirs, "spwn-next", "engine.sock")
	before := inventory(t, theirs)
	held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, "SPWN_ENGINE_SOCKET="+elsewhere, "XDG_STATE_HOME="+theirs)
		return exit, stderr
	})
	p.opened(t)
	for _, finding := range moved(before, inventory(t, theirs)) {
		t.Error(finding)
	}
}

// invariant: a home that is not written clean gives the engine no place: it is refused before any effect, and the
// released Spwn's state keeps every byte.
func TestAnUncleanHomeIsRefused(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	p.theirs(t)
	if err := os.Mkdir(filepath.Join(p.home, "away"), 0o700); err != nil {
		t.Fatal(err)
	}
	before := inventory(t, p.home)
	exit, stdout, stderr := told(t, binary, t.TempDir(), filepath.Join(p.home, "away")+"/..", strings.NewReader(""), engine)
	if want := fmt.Sprintf(unplaced, ""); exit != 1 || stdout != "" || stderr != want {
		t.Fatalf("the engine in an unclean home:\n exit %d, want 1\n stdout %q\n stderr %q\n   want %q", exit, stdout, stderr, want)
	}
	unchanged(t, before, inventory(t, p.home))
}

// invariant: a socket's path holds fewer than 104 bytes on macOS, so a home that puts the socket at 104 bytes or more
// refuses the engine before it makes anything, and one byte shorter opens it.
func TestAHomeTooLongForTheSocketIsRefused(t *testing.T) {
	binary := build(t, root)
	under := homed(t)
	tail := len("/.local/state/spwn-next/engine.sock")
	for _, c := range []struct {
		bytes, exit int
	}{{104, 1}, {103, 0}} {
		home := filepath.Join(under, strings.Repeat("h", c.bytes-tail-len(under)-1))
		if err := os.Mkdir(home, 0o700); err != nil {
			t.Fatal(err)
		}
		socket := filepath.Join(home, ".local", "state", "spwn-next", "engine.sock")
		if len(socket) != c.bytes {
			t.Fatalf("the proof put the socket at %d bytes, not %d", len(socket), c.bytes)
		}
		before := inventory(t, home)
		exit, stdout, stderr := told(t, binary, t.TempDir(), home, strings.NewReader(""), engine)
		if c.exit == 0 {
			if exit != 0 || stderr != "" {
				t.Errorf("the engine at %d bytes: exit %d, stderr %q, want it open", c.bytes, exit, stderr)
			}
			continue
		}
		if want := fmt.Sprintf(unplaced, ": "+socket+": 104 bytes, and a socket's path holds fewer"); exit != 1 || stdout != "" || stderr != want {
			t.Errorf("the engine at %d bytes:\n exit %d, want 1\n stdout %q\n stderr %q\n   want %q", c.bytes, exit, stdout, stderr, want)
		}
		unchanged(t, before, inventory(t, home))
	}
}

// value: a home a refused engine left exactly as it was: no path gone, changed or added.
func unchanged(t *testing.T, before, after map[string]entry) {
	t.Helper()
	for name, was := range before {
		if now, kept := after[name]; !kept || !same(was, now) {
			t.Errorf("%s: the refused engine removed or changed it", name)
		}
	}
	for name := range after {
		if _, taken := before[name]; !taken {
			t.Errorf("%s: written by the refused engine", name)
		}
	}
}

// invariant: the engine binds its socket and the ssh agent's beside it 0600 in a folder 0700 that holds its state
// alone, and makes the folder of its machines 0700 in a folder 0700 that holds its data alone.
func TestTheSocketIsTheOwnersAlone(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine)
		return exit, stderr
	})
	p.opened(t)
	for at, mode := range map[string]os.FileMode{p.state: 0o700, p.socket: 0o600, filepath.Join(p.state, "agent.sock"): 0o600, p.lock: 0o600, p.data: 0o700, p.machines: 0o700} {
		info, err := os.Stat(at)
		if err != nil {
			t.Fatal(err)
		}
		if info.Mode().Perm() != mode {
			t.Fatalf("%s is %v, want %v", at, info.Mode().Perm(), mode)
		}
	}
}

// value: the roots of the system at their defaults under a home, where the released Spwn keeps its tree.
func defaults(home string) []string {
	return []string{"XDG_CONFIG_HOME=" + home + "/.config", "XDG_DATA_HOME=" + home + "/.local/share",
		"XDG_STATE_HOME=" + home + "/.local/state", "XDG_CACHE_HOME=" + home + "/.cache"}
}

// value: the four folders the engine of this tree may write in a home whose roots are the system's defaults.
var own = []string{".config/spwn-next", ".local/share/spwn-next", ".local/state/spwn-next", ".cache/spwn-next"}

// value: what a path of a home is, read to the byte: its kind and mode, its time of change, and its content.
type entry struct {
	mode    fs.FileMode
	changed time.Time
	sum     [sha256.Size]byte
}

func inventory(t *testing.T, home string) map[string]entry {
	t.Helper()
	all := map[string]entry{}
	err := filepath.WalkDir(home, func(at string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		name, _ := filepath.Rel(home, at)
		e := entry{mode: info.Mode()}
		if !d.IsDir() {
			e.changed = info.ModTime()
		}
		if info.Mode().IsRegular() {
			raw, err := os.ReadFile(at)
			if err != nil {
				return err
			}
			e.sum = sha256.Sum256(raw)
		}
		all[name] = e
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return all
}

// value: what moved in a home between two inventories: a path taken before that is gone or changed, or a new path
// outside the four folders of the engine's own.
func moved(before, after map[string]entry) []string {
	var v []string
	for name, was := range before {
		now, kept := after[name]
		switch {
		case !kept:
			v = append(v, name+": the engine removed it")
		case !same(was, now):
			v = append(v, name+": the engine changed it")
		}
	}
	for name := range after {
		if _, seeded := before[name]; !seeded && !slices.ContainsFunc(own, func(folder string) bool { return name == folder || strings.HasPrefix(name, folder+"/") }) {
			v = append(v, name+": written outside the engine's own folders")
		}
	}
	slices.Sort(v)
	return v
}

func seeded(t *testing.T, home string) {
	t.Helper()
	for name, content := range released.Tree {
		at := filepath.Join(home, name)
		if err := os.MkdirAll(filepath.Dir(at), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
}

// value: the looking calls of the pages the desktop draws from the engine: its status, what needs the owner, the
// permissions of this Mac, and the Overview, Storage and Sign-ins of a machine.
var looking = [][]string{{"status"}, {"needs", "list"}, {"permissions", "list"}, {"overview", "read", "dev"}, {"storage", "show", "dev"}, {"accounts", "list", "dev"}}

// invariant: the engine of this tree, open beside the released Spwn's whole tree, writes in its own four folders and
// nowhere else, and runs no hypervisor. A home seeded with the released tree, its socket answering and a recording
// `tart` first on the PATH, sees the engine opened, asked every looking call, killed with no word, opened again over
// the socket it left, asked, and closed by the end of its stdin; then every seeded path, the released programs of
// `~/.local/bin` among them, is the same bytes with the same time of change, the released socket is the same file
// and still answers, every new path lies under one of the four `spwn-next` folders, and `tart` never ran.
func TestTheEngineWritesNothingOutsideItsFolder(t *testing.T) {
	binary := build(t, root)
	home := homed(t)
	seeded(t, home)
	theirs := filepath.Join(home, ".local/state", released.Leaf, "engine.sock")
	socketBefore := listening(t, theirs)
	before := inventory(t, home)
	p := place{home: home, socket: filepath.Join(home, ".local/state/spwn-next/engine.sock"), lock: filepath.Join(home, ".local/state/spwn-next/engine.lock")}
	hypervisor := t.TempDir()
	ran := filepath.Join(hypervisor, "tart-ran")
	if err := os.WriteFile(filepath.Join(hypervisor, "tart"), []byte("#!/bin/sh\necho \"$@\" >> '"+ran+"'\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	adds := append(defaults(home), "PATH="+hypervisor+":"+os.Getenv("PATH"))

	first := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	if exit, _, stderr := told(t, binary, t.TempDir(), home, nil, []string{"status"}, adds...); exit != 0 {
		t.Fatalf("spwn-next status: exit %d\n%s", exit, stderr)
	}
	for _, call := range looking {
		told(t, binary, t.TempDir(), home, nil, call, adds...)
	}
	if err := syscall.Kill(p.pid(t), syscall.SIGKILL); err != nil {
		t.Fatal(err)
	}
	first()
	second := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	if exit, _, stderr := told(t, binary, t.TempDir(), home, nil, []string{"status"}, adds...); exit != 0 {
		t.Fatalf("spwn-next status: exit %d\n%s", exit, stderr)
	}
	if exit, stderr := ended(t, p.pid(t), second); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}

	for _, finding := range moved(before, inventory(t, home)) {
		t.Error(finding)
	}
	if asked, err := os.ReadFile(ran); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("the engine ran tart: %q", asked)
	}
	untouched(t, theirs, socketBefore)
	if _, err := os.Stat(p.socket); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("the engine left its socket behind: %v", err)
	}
}

// value: the one line the desktop asks to draw the Overview of every machine, on a connection of its own.
const overviewOfEvery = `{"call":"pages.read","input":{"page":"machine/overview"}}`

// value: the last line the engine writes back to one call asked on a connection of its own.
func toldBack(t *testing.T, socket, line string) string {
	t.Helper()
	conn, err := net.DialTimeout("unix", socket, time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if _, err := io.WriteString(conn, line+"\n"); err != nil {
		t.Fatal(err)
	}
	last := ""
	lines := bufio.NewScanner(conn)
	lines.Buffer(make([]byte, 1<<20), 4<<20)
	for lines.Scan() {
		last = lines.Text()
	}
	return last
}

// invariant: the footprint of the engine on the released Spwn is one list. Opened as Spwn Next opens it, with the
// released command line at its place in the home writing down every run of it word by word, `ssh` beside it where
// the proof's build runs it from, its other programs first on the PATH, and asked the Overview of every machine once, then closed by the end of its stdin, the engine ran that
// command line exactly once, with exactly the words `machines --this-mac --json`, and ran none of the other programs
// of the released Spwn: neither `ssh`, since no machine runs, nor `tart`.
func TestTheEngineAsksTheReleasedSpwnOneListAndNothingElse(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	folder := t.TempDir()
	runs := filepath.Join(folder, "runs")
	writes := `{ printf '%s' "$(basename "$0")"; for word in "$@"; do printf ' [%s]' "$word"; done; printf '\n'; } >> '` + runs + "'\n"
	programs := map[string]string{
		filepath.Join(stationed(t, p.home), released.Program): "#!/bin/sh\n" + writes + listsLab,
		filepath.Join(stationed(t, p.home), "ssh"):            "#!/bin/sh\n" + writes + "exit 255\n",
		filepath.Join(folder, "ssh"):                          "#!/bin/sh\n" + writes + "exit 255\n",
		filepath.Join(folder, "tart"):                         "#!/bin/sh\n" + writes + "exit 1\n",
	}
	for at, script := range programs {
		if err := os.WriteFile(at, []byte(script), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	adds := append(defaults(p.home), "PATH="+folder+":"+os.Getenv("PATH"))
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	if told := toldBack(t, p.socket, overviewOfEvery); !strings.Contains(told, `lab`) {
		t.Errorf("the Overview of every machine does not show the machine the released Spwn lists:\n%s", told)
	}
	if exit, stderr := ended(t, p.pid(t), closed); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}
	ran, err := os.ReadFile(runs)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	if want := released.Program + " [machines] [--this-mac] [--json]\n"; string(ran) != want {
		t.Errorf("the engine ran, of the released Spwn's programs:\n%s\nwant exactly one list:\n%s", ran, want)
	}
}

// value: the released command line's answer when this Mac runs one machine, `lab`, stopped.
const listsLab = `printf '{"macs":[{"name":"this","this_mac":true,"vms":[{"name":"lab","state":"stopped"}]}]}\n'` + "\n"

// value: the folder of the home the released Spwn installs its command line in, made as it makes it: the owner's
// alone, which no one else can change.
func stationed(t *testing.T, home string) string {
	t.Helper()
	bin := filepath.Join(home, ".local", "bin")
	if err := os.MkdirAll(bin, 0o755); err != nil {
		t.Fatal(err)
	}
	return bin
}

// value: the PATH launchd hands an app opened from the Finder or by `open`, which holds no folder of the home.
const launched = "/usr/bin:/bin:/usr/sbin:/sbin"

// invariant: an app opened from the Finder still reads its pages. Opened with launchd's PATH alone, which holds no
// `~/.local/bin`, the engine finds the released command line at its place in the home: the Overview of every machine
// and the list of the machines both show the machine it lists.
func TestThePagesReadWithThePathOfAnAppOpenedFromTheFinder(t *testing.T) {
	binary := build(t, root)
	p := placed(t)
	if err := os.WriteFile(filepath.Join(stationed(t, p.home), released.Program), []byte("#!/bin/sh\n"+listsLab), 0o755); err != nil {
		t.Fatal(err)
	}
	adds := append(defaults(p.home), "PATH="+launched)
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), p.home, stdin, engine, adds...)
		return exit, stderr
	})
	p.opened(t)
	if told := toldBack(t, p.socket, overviewOfEvery); !strings.Contains(told, `lab`) || strings.Contains(told, `"error"`) {
		t.Errorf("the Overview of every machine, with launchd's PATH:\n%s", told)
	}
	if exit, stdout, stderr := told(t, binary, t.TempDir(), p.home, nil, []string{"machines", "list"}, adds...); exit != 0 || stdout != "lab\tstopped\n" {
		t.Errorf("machines list, with launchd's PATH: exit %d\n%s%s", exit, stdout, stderr)
	}
	if exit, stderr := ended(t, p.pid(t), closed); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}
}
