package local_test

import (
	"os"
	"strconv"
	"testing"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/internal/infrastructure/local"
)

// value: a pseudo-terminal opened for the proof alone, by the path of its follower end.
func pseudoTerminal(t *testing.T) *os.File {
	t.Helper()
	leader, err := os.OpenFile("/dev/ptmx", os.O_RDWR|unix.O_NOCTTY, 0)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = leader.Close() })
	if err := unix.IoctlSetPointerInt(int(leader.Fd()), unix.TIOCSPTLCK, 0); err != nil {
		t.Fatal(err)
	}
	number, err := unix.IoctlGetInt(int(leader.Fd()), unix.TIOCGPTN)
	if err != nil {
		t.Fatal(err)
	}
	follower, err := os.OpenFile("/dev/pts/"+strconv.Itoa(number), os.O_RDWR|unix.O_NOCTTY, 0)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = follower.Close() })
	return follower
}

// value: the streams of this process held by the files given, standard input then errors, until the proof ends.
func heldBy(t *testing.T, input, errs *os.File) {
	t.Helper()
	for fd, by := range map[int]*os.File{0: input, 2: errs} {
		kept, err := unix.Dup(fd)
		if err != nil {
			t.Fatal(err)
		}
		if err := unix.Dup2(int(by.Fd()), fd); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_ = unix.Dup2(kept, fd)
			_ = unix.Close(kept)
		})
	}
}

// invariant: a process whose standard input and stream of errors are no terminal is in no session; one whose stream
// of errors is a terminal is in its own session, on that terminal's device.
func TestASessionIsReadFromTheTerminalOfAStream(t *testing.T) {
	null, err := os.Open(os.DevNull)
	if err != nil {
		t.Fatal(err)
	}
	defer null.Close()
	terminal := pseudoTerminal(t)
	var device unix.Stat_t
	if err := unix.Fstat(int(terminal.Fd()), &device); err != nil {
		t.Fatal(err)
	}
	id, err := unix.Getsid(0)
	if err != nil {
		t.Fatal(err)
	}
	heldBy(t, null, null)
	if session, found := (local.Sessions{}).Here(); found {
		t.Errorf("no stream is a terminal, yet the session %+v is found", session)
	}
	heldBy(t, null, terminal)
	if session, found := (local.Sessions{}).Here(); !found || session != (contract.Session{ID: id, Device: uint64(device.Rdev)}) {
		t.Errorf("got %+v %v, want the session %d on the device %d", session, found, id, device.Rdev)
	}
}

// value: a process id past the most Linux ever gives, so no process leads it.
const neverLed = 1 << 30

// invariant: a session led by a process that runs, this one, runs; one no process leads, and no session at all, are
// gone. The proof's own session is not judged: a run started from a terminal since closed is in one whose leader
// ended.
func TestASessionRunsWhileItsLeaderDoes(t *testing.T) {
	id := os.Getpid()
	sessions := local.Sessions{}
	if !sessions.Alive(id) || sessions.Alive(neverLed) || sessions.Alive(0) {
		t.Errorf("this session %d runs %v; one no process leads runs %v; no session runs %v", id, sessions.Alive(id), sessions.Alive(neverLed), sessions.Alive(0))
	}
}
