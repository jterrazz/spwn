package replaced

import (
	"net"
	"os"
	"path/filepath"
	"testing"
)

// value: the released Spwn's engine as a proof stands it: a listener at its socket in the folder of its state under
// the root of state given, taking every connection and saying nothing, closed when the proof ends.
func Answering(t *testing.T, root string) {
	t.Helper()
	folder := filepath.Join(root, "station")
	if err := os.MkdirAll(folder, 0o700); err != nil {
		t.Fatal(err)
	}
	listener, err := net.Listen("unix", filepath.Join(folder, "engine.sock"))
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
}
