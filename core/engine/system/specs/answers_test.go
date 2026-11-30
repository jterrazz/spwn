package specs_test

import (
	"net"
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/core/engine/system"
)

// invariant: a socket answers while something listens on it, and nothing else answers: no path, a path nothing is at,
// a plain file, and a socket left once its listener closed.
func TestASocketAnswersOnlyWhileSomethingListensOnIt(t *testing.T) {
	folder, err := os.MkdirTemp("", "answers")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(folder) })
	listening, left, plain := filepath.Join(folder, "on.sock"), filepath.Join(folder, "left.sock"), filepath.Join(folder, "plain")
	listener, err := net.Listen("unix", listening)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = listener.Close() })
	closed, err := net.Listen("unix", left)
	if err != nil {
		t.Fatal(err)
	}
	closed.(*net.UnixListener).SetUnlinkOnClose(false)
	_ = closed.Close()
	if err := os.WriteFile(plain, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if !system.Answers(listening) {
		t.Errorf("%s: a listener is there, and it was said to answer nothing", listening)
	}
	for _, path := range []string{"", filepath.Join(folder, "none.sock"), plain, left} {
		if system.Answers(path) {
			t.Errorf("%q: nothing listens there, and it was said to answer", path)
		}
	}
}
