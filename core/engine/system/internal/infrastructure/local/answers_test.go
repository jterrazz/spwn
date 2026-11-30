package local

import (
	"os"
	"path/filepath"
	"testing"

	"golang.org/x/sys/unix"
)

// value: a socket bound at path, listening when listens says so, closed when the proof ends; a socket bound and never
// listened on is the socket a listener leaves once it closed.
func bound(t *testing.T, path string, listens bool) {
	t.Helper()
	fd, err := unix.Socket(unix.AF_UNIX, unix.SOCK_STREAM, 0)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = unix.Close(fd) })
	if err := unix.Bind(fd, &unix.SockaddrUnix{Name: path}); err != nil {
		t.Fatal(err)
	}
	if listens {
		if err := unix.Listen(fd, 1); err != nil {
			t.Fatal(err)
		}
	}
}

// invariant: a socket answers while something listens on it, and nothing else answers: no path, a path nothing is at,
// a plain file, and a socket nobody listens on.
func TestASocketAnswersOnlyWhileSomethingListensOnIt(t *testing.T) {
	folder, err := os.MkdirTemp("", "answers")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(folder) })
	listening, left, plain := filepath.Join(folder, "on.sock"), filepath.Join(folder, "left.sock"), filepath.Join(folder, "plain")
	bound(t, listening, true)
	bound(t, left, false)
	if err := os.WriteFile(plain, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if !Answers(listening) {
		t.Errorf("%s: a listener is there, and it was said to answer nothing", listening)
	}
	for _, path := range []string{"", filepath.Join(folder, "none.sock"), plain, left} {
		if Answers(path) {
			t.Errorf("%q: nothing listens there, and it was said to answer", path)
		}
	}
}
