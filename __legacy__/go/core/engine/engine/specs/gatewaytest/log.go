package gatewaytest

import (
	"context"
	"sync"
	"testing"
	"time"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/internal/application/gateway"
)

// invariant: every adapter of Log passes this suite. open answers a log with no line, and the one way to write it a
// line as the engine writes one: the part of the program it is about, and what it says.
func Log(t *testing.T, open func(t *testing.T) (log gateway.Log, write func(from, says string))) {
	said := func(lines []contract.Line) []string {
		var all []string
		for _, line := range lines {
			if line.At == "" {
				all = append(all, "a line with no time")
			}
			all = append(all, line.From+" "+line.Says)
		}
		return all
	}
	read := func(t *testing.T, log gateway.Log) [][]string {
		t.Helper()
		var handed [][]string
		if err := log.Read(context.Background(), false, func(lines []contract.Line) { handed = append(handed, said(lines)) }); err != nil {
			t.Fatal(err)
		}
		return handed
	}

	t.Run("a log with no line hands none, once", func(t *testing.T) {
		log, _ := open(t)
		if handed := read(t, log); len(handed) != 1 || len(handed[0]) != 0 {
			t.Errorf("got %q", handed)
		}
	})
	t.Run("the lines written are handed at once, oldest first", func(t *testing.T) {
		log, write := open(t)
		write("engine", "opened")
		write("example", "noted")
		if handed := read(t, log); len(handed) != 1 || len(handed[0]) != 2 || handed[0][0] != "engine opened" || handed[0][1] != "example noted" {
			t.Errorf("got %q", handed)
		}
	})
	t.Run("a follow hands each line written after, in order, and answers nil once its context is done", func(t *testing.T) {
		log, write := open(t)
		write("engine", "opened")
		ctx, stop := context.WithCancel(context.Background())
		defer stop()
		var mu sync.Mutex
		var handed [][]string
		ended := make(chan error, 1)
		go func() {
			ended <- log.Read(ctx, true, func(lines []contract.Line) {
				mu.Lock()
				defer mu.Unlock()
				handed = append(handed, said(lines))
			})
		}()
		seen := func(want int) bool {
			for deadline := time.Now().Add(5 * time.Second); time.Now().Before(deadline); time.Sleep(10 * time.Millisecond) {
				mu.Lock()
				var all int
				for _, lines := range handed {
					all += len(lines)
				}
				mu.Unlock()
				if all >= want {
					return true
				}
			}
			return false
		}
		if !seen(1) {
			t.Fatal("the line written before the follow was never handed")
		}
		write("engine", "quit refused")
		write("example", "noted")
		if !seen(3) {
			t.Fatal("the lines written after the follow began were never handed")
		}
		stop()
		select {
		case err := <-ended:
			if err != nil {
				t.Errorf("the follow ended with %v, want nil", err)
			}
		case <-time.After(5 * time.Second):
			t.Fatal("the follow outlived its context by five seconds")
		}
		mu.Lock()
		defer mu.Unlock()
		var all []string
		for _, lines := range handed {
			all = append(all, lines...)
		}
		if len(handed[0]) != 1 || len(all) != 3 || all[0] != "engine opened" || all[1] != "engine quit refused" || all[2] != "example noted" {
			t.Errorf("handed %q, want the opening first, then each line written after in order", handed)
		}
	})
}
