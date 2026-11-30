package specs_test

import (
	"bufio"
	"bytes"
	"errors"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"
)

const root = "../../.."

// value: the program, built once for every proof of this file.
var binary string

func TestMain(m *testing.M) {
	if os.Getenv("SPWN_PROOF_PARENT") != "" {
		parent()
		return
	}
	dir, err := os.MkdirTemp("", "engine-proof-")
	if err != nil {
		panic(err)
	}
	binary = filepath.Join(dir, "spwn-next")
	command := exec.Command("go", "build", "-o", binary, "./app/cli")
	command.Dir, command.Env = root, append(os.Environ(), "GOWORK=off")
	if out, err := command.CombinedOutput(); err != nil {
		panic("the program does not build: " + err.Error() + "\n" + string(out))
	}
	code := m.Run()
	_ = os.RemoveAll(dir)
	os.Exit(code)
}

// invariant: the stand-in for Spwn Next: it starts the engine as its child, holds the write end of its stdin, says
// the child's pid, and waits to be killed, half a minute at most. Nothing else holds that pipe.
func parent() {
	child := exec.Command(os.Getenv("SPWN_PROOF_PARENT"), "internal", "engine")
	child.Stdout, child.Stderr = os.Stderr, os.Stderr
	held, err := child.StdinPipe()
	if err != nil {
		os.Exit(1)
	}
	if err := child.Start(); err != nil {
		os.Exit(1)
	}
	os.Stdout.WriteString(strconv.Itoa(child.Process.Pid) + "\n")
	time.Sleep(30 * time.Second)
	_ = held.Close()
}

// value: a sandbox the engine is placed in: a HOME and a folder of state of its own, never the owner's.
type sandbox struct {
	env    []string
	state  string
	socket string
	lock   string
}

func sandboxed(t *testing.T) sandbox {
	t.Helper()
	home, state := t.TempDir(), t.TempDir()
	env := []string{"HOME=" + home, "XDG_STATE_HOME=" + state, "PATH=" + os.Getenv("PATH")}
	folder := filepath.Join(state, "spwn-next")
	return sandbox{env: env, state: folder, socket: filepath.Join(folder, "engine.sock"), lock: filepath.Join(folder, "engine.lock")}
}

// value: an engine started by the proof itself, which holds its stdin as Spwn Next does.
type started struct {
	command *exec.Cmd
	stdin   io.WriteCloser
	stderr  *bytes.Buffer
}

func (s sandbox) start(t *testing.T) started {
	t.Helper()
	command := exec.Command(binary, "internal", "engine")
	command.Dir, command.Env = t.TempDir(), s.env
	var stderr bytes.Buffer
	command.Stderr = &stderr
	stdin, err := command.StdinPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := command.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = stdin.Close()
		_ = command.Wait()
	})
	return started{command: command, stdin: stdin, stderr: &stderr}
}

func (s sandbox) answers() bool {
	conn, err := net.DialTimeout("unix", s.socket, 200*time.Millisecond)
	if err != nil {
		return false
	}
	_ = conn.Close()
	return true
}

func (s sandbox) awaitOpen(t *testing.T) {
	t.Helper()
	for deadline := time.Now().Add(10 * time.Second); time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
		if s.answers() {
			return
		}
	}
	t.Fatalf("the engine never answered on %s", s.socket)
}

// value: whether the process of that pid is gone, its socket removed and its lock free, within the time given.
func (s sandbox) gone(pid int, within time.Duration) bool {
	for deadline := time.Now().Add(within); time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
		_, statErr := os.Stat(s.socket)
		if errors.Is(syscall.Kill(pid, 0), syscall.ESRCH) && errors.Is(statErr, os.ErrNotExist) && s.free() {
			return true
		}
	}
	return false
}

func (s sandbox) free() bool {
	file, err := os.OpenFile(s.lock, os.O_RDWR, 0)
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

// invariant: the engine dies with Spwn Next, by any death: the parent killed with no word closes the pipe of its
// stdin, and the engine is gone within two seconds, its socket removed and its lock free.
func TestTheEngineDiesWithItsParent(t *testing.T) {
	s := sandboxed(t)
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	parent := exec.Command(self)
	parent.Env = append(s.env, "SPWN_PROOF_PARENT="+binary)
	out, err := parent.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := parent.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = parent.Process.Kill()
		_ = parent.Wait()
	})
	line, err := bufio.NewReader(out).ReadString('\n')
	if err != nil {
		t.Fatal(err)
	}
	child, err := strconv.Atoi(strings.TrimSpace(line))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if t.Failed() {
			_ = syscall.Kill(child, syscall.SIGKILL)
		}
	})
	s.awaitOpen(t)
	if err := parent.Process.Signal(syscall.SIGKILL); err != nil {
		t.Fatal(err)
	}
	_ = parent.Wait()
	if !s.gone(child, 2*time.Second) {
		_ = syscall.Kill(child, syscall.SIGKILL)
		t.Fatalf("the engine %d outlived its parent by two seconds", child)
	}
}

// invariant: the end of its stdin ends the engine while its parent lives on: the parent closes the pipe, and the
// engine is gone within two seconds, cleanly, its socket removed and its lock free.
func TestTheEngineEndsWithItsStdin(t *testing.T) {
	s := sandboxed(t)
	engine := s.start(t)
	s.awaitOpen(t)
	if err := engine.stdin.Close(); err != nil {
		t.Fatal(err)
	}
	ended := make(chan error, 1)
	go func() { ended <- engine.command.Wait() }()
	select {
	case err := <-ended:
		if err != nil {
			t.Fatalf("the engine did not end cleanly at the end of its stdin: %v\n%s", err, engine.stderr)
		}
	case <-time.After(2 * time.Second):
		_ = engine.command.Process.Kill()
		<-ended
		t.Fatal("the engine outlived the end of its stdin by two seconds")
	}
	if !s.gone(engine.command.Process.Pid, 2*time.Second) {
		t.Fatal("the engine left its socket or its lock behind")
	}
}

// invariant: SIGTERM, what Spwn Next sends at quit, ends the engine as the end of its stdin does.
func TestTheEngineEndsOnTerm(t *testing.T) {
	s := sandboxed(t)
	engine := s.start(t)
	s.awaitOpen(t)
	if err := engine.command.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	if err := engine.command.Wait(); err != nil {
		t.Fatalf("the engine did not end cleanly on SIGTERM: %v\n%s", err, engine.stderr)
	}
	if !s.gone(engine.command.Process.Pid, 2*time.Second) {
		t.Fatal("the engine left its socket or its lock behind")
	}
}

// invariant: a second engine on the same place is refused the lock: it names the pid that holds the socket and
// exits as refused, before any effect; the first keeps its socket, the same file, and keeps answering.
func TestASecondEngineIsRefusedTheSocket(t *testing.T) {
	s := sandboxed(t)
	first := s.start(t)
	s.awaitOpen(t)
	before, err := os.Stat(s.socket)
	if err != nil {
		t.Fatal(err)
	}
	second := exec.Command(binary, "internal", "engine")
	second.Dir, second.Env, second.Stdin = t.TempDir(), s.env, strings.NewReader("")
	var stdout, stderr bytes.Buffer
	second.Stdout, second.Stderr = &stdout, &stderr
	exit := 0
	var exited *exec.ExitError
	if err := second.Run(); errors.As(err, &exited) {
		exit = exited.ExitCode()
	} else if err != nil {
		t.Fatal(err)
	}
	pid := strconv.Itoa(first.command.Process.Pid)
	want := "another engine answers on this socket: " + s.socket + ": pid " + pid + "\n  repair: quit the Spwn Next that holds it, or wait for it to end, then open it again\n"
	if exit != 2 || stdout.String() != "" || stderr.String() != want {
		t.Fatalf("the second engine:\n exit %d, want 2\n stdout %q\n stderr %q\n   want %q", exit, stdout.String(), stderr.String(), want)
	}
	after, err := os.Stat(s.socket)
	if err != nil {
		t.Fatalf("the first engine's socket is gone: %v", err)
	}
	if !os.SameFile(before, after) || !s.answers() {
		t.Fatal("the first engine's socket was replaced or no longer answers")
	}
}

// value: a refused engine's run: its status and its two streams.
type refusal struct {
	exit           int
	stdout, stderr string
}

func (s sandbox) refused(t *testing.T, env ...string) refusal {
	t.Helper()
	engine := exec.Command(binary, "internal", "engine")
	engine.Dir, engine.Env, engine.Stdin = t.TempDir(), append(slices.Clone(s.env), env...), strings.NewReader("")
	var stdout, stderr bytes.Buffer
	engine.Stdout, engine.Stderr = &stdout, &stderr
	exit := 0
	var exited *exec.ExitError
	if err := engine.Run(); errors.As(err, &exited) {
		exit = exited.ExitCode()
	} else if err != nil {
		t.Fatal(err)
	}
	return refusal{exit: exit, stdout: stdout.String(), stderr: stderr.String()}
}

// value: a socket another program answers on, which no engine of this tree holds the lock of.
func listening(t *testing.T, socket string) net.Listener {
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
	return listener
}

func untouched(t *testing.T, socket string, before os.FileInfo) {
	t.Helper()
	after, err := os.Stat(socket)
	if err != nil {
		t.Fatalf("the socket that answered is gone: %v", err)
	}
	conn, err := net.DialTimeout("unix", socket, time.Second)
	if err != nil {
		t.Fatalf("the socket that answered no longer answers: %v", err)
	}
	_ = conn.Close()
	if !os.SameFile(before, after) {
		t.Fatal("the socket that answered was replaced")
	}
}

// invariant: a socket that answers at the engine's place, with no engine holding the lock, is another's: the engine
// is refused before any effect, and that socket stays the same file and keeps answering.
func TestASocketThatAnswersIsNeverTaken(t *testing.T) {
	s := sandboxed(t)
	listening(t, s.socket)
	before, err := os.Stat(s.socket)
	if err != nil {
		t.Fatal(err)
	}
	got := s.refused(t)
	want := "another engine answers on this socket: " + s.socket + "\n  repair: quit the Spwn Next that holds it, or wait for it to end, then open it again\n"
	if got.exit != 2 || got.stdout != "" || got.stderr != want {
		t.Fatalf("the engine beside a live socket:\n exit %d, want 2\n stdout %q\n stderr %q\n   want %q", got.exit, got.stdout, got.stderr, want)
	}
	untouched(t, s.socket, before)
}

// invariant: a socket placed in a folder that is not spwn-next's own is refused before any effect: the released
// Spwn's socket, which answers, is never bound, locked or removed, and nothing is written beside it.
func TestASocketOutsideItsOwnFolderIsRefused(t *testing.T) {
	s := sandboxed(t)
	released := filepath.Join(t.TempDir(), "spwn", "engine.sock")
	listening(t, released)
	before, err := os.Stat(released)
	if err != nil {
		t.Fatal(err)
	}
	got := s.refused(t, "SPWN_ENGINE_SOCKET="+released)
	want := "the socket is not in a folder of spwn-next's own: " + released + "\n  repair: set SPWN_ENGINE_SOCKET to a socket in a folder named spwn-next, or unset it, then open Spwn again\n"
	if got.exit != 2 || got.stdout != "" || got.stderr != want {
		t.Fatalf("the engine on the released Spwn's socket:\n exit %d, want 2\n stdout %q\n stderr %q\n   want %q", got.exit, got.stdout, got.stderr, want)
	}
	untouched(t, released, before)
	entries, err := os.ReadDir(filepath.Dir(released))
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 {
		t.Fatalf("the engine wrote beside the released Spwn's socket: %v", entries)
	}
}

// invariant: the engine binds its socket 0600 in a folder 0700 that holds its state alone.
func TestTheSocketIsTheOwnersAlone(t *testing.T) {
	s := sandboxed(t)
	s.start(t)
	s.awaitOpen(t)
	for place, mode := range map[string]os.FileMode{s.state: 0o700, s.socket: 0o600, s.lock: 0o600} {
		info, err := os.Stat(place)
		if err != nil {
			t.Fatal(err)
		}
		if info.Mode().Perm() != mode {
			t.Fatalf("%s is %v, want %v", place, info.Mode().Perm(), mode)
		}
	}
}
