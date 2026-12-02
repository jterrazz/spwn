package engine

import (
	"path/filepath"
	"syscall"
	"testing"
	"time"

	core "spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/gatewaytest"
)

// invariant: the log the engine writes in its own folder is read as the port `Log` says: a folder held as the engine
// holds it, its log opened as the engine opens it, and each line written by the engine's own writer.
func TestTheLogOfTheEnginesFolderKeepsThePort(t *testing.T) {
	gatewaytest.Log(t, func(t *testing.T) (core.Log, func(from, says string)) {
		state := filepath.Join(t.TempDir(), ".local", "state", "spwn-next")
		p := Process{State: state}
		folder, refused := p.trusted(true)
		if refused != nil {
			t.Fatal(refused)
		}
		t.Cleanup(func() { _ = syscall.Close(folder) })
		file, refused := p.logged(folder)
		if refused != nil {
			t.Fatal(refused)
		}
		t.Cleanup(func() { _ = file.Close() })
		return Log{State: state, Every: 10 * time.Millisecond}, func(from, says string) { write(file, from, says) }
	})
}
