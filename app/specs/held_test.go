package specs_test

import (
	"io"
	"os"
	"sync"
	"testing"
	"time"
)

// invariant: a run held open as Spwn Next holds its engine: `run`, which hands the program to `told`, reads the read
// end of a pipe on its stdin and runs beside the proof, which holds the write end. Closing it ends the run: `closed`
// does, and answers the exit status and the stderr of the run; the end of the proof does at the latest.
func held(t *testing.T, run func(stdin io.Reader) (exit int, stderr string)) (closed func() (int, string)) {
	t.Helper()
	stdin, holder, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	type end struct {
		exit   int
		stderr string
	}
	ended := make(chan end, 1)
	go func() {
		defer stdin.Close()
		exit, stderr := run(stdin)
		ended <- end{exit, stderr}
	}()
	var once sync.Once
	var last end
	closed = func() (int, string) {
		once.Do(func() {
			_ = holder.Close()
			last = <-ended
		})
		return last.exit, last.stderr
	}
	t.Cleanup(func() { closed() })
	return closed
}

// value: whether `holds` comes true within the time given, asked every 20 ms.
func soon(limit time.Duration, holds func() bool) bool {
	for deadline := time.Now().Add(limit); time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
		if holds() {
			return true
		}
	}
	return false
}
