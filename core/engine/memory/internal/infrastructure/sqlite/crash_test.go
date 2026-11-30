package sqlite

import (
	"bufio"
	"context"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"spwn.sh/core/engine/memory/contract"
)

// value: the writer the crash proof kills: this test binary, run again on one case, with the folder and the moment it
// waits at as its words.
func TestTheWriterThatIsKilled(t *testing.T) {
	if flag.NArg() != 2 {
		t.Skip("run by the crash proof alone")
	}
	dir, moment := flag.Arg(0), flag.Arg(1)
	folder := hold(t, dir)
	ctx := context.Background()
	shelf, err := Open(ctx, folder, nil)
	if err != nil {
		t.Fatal(err)
	}
	for i := range 100 {
		if err := shelf.Put(ctx, "probe.kept", fmt.Sprintf("k%03d", i), []byte("kind: probe\nn: "+strconv.Itoa(i)+"\n")); err != nil {
			t.Fatal(err)
		}
	}
	if moment == "between" {
		fmt.Println("between")
		time.Sleep(time.Hour)
	}
	_ = shelf.Close()
	_, err = Open(ctx, folder, []contract.Step{step(1, "rewrites every row, then waits", func(ctx context.Context, rows contract.Rows) error {
		kept, err := rows.List(ctx, "probe.kept")
		if err != nil {
			return err
		}
		for _, row := range kept {
			if err := rows.Put(ctx, row.Store, row.Key, []byte("overwritten")); err != nil {
				return err
			}
		}
		for i := range 20000 {
			if err := rows.Put(ctx, "probe.partial", strconv.Itoa(i), make([]byte, 1024)); err != nil {
				return err
			}
		}
		fmt.Println("inside")
		time.Sleep(time.Hour)
		return nil
	})})
	t.Fatal(err)
}

// invariant: a writer killed with no warning, between two writes or inside a step, leaves a memory that opens whole,
// holding every write it finished and none of the step it was inside; until the engine opens it again, a read with no
// engine refuses it rather than miss the writes its log holds. The step rewrites the kept rows first, then
// writes past what the database holds in its cache, so the kill finds the rewritten pages already in the file.
func TestAWriterKilledWithNoWarningLeavesTheMemoryWhole(t *testing.T) {
	for _, moment := range []string{"between", "inside"} {
		t.Run(moment, func(t *testing.T) {
			dir, folder := held(t)
			writer := exec.Command(os.Args[0], "-test.run=^TestTheWriterThatIsKilled$", "-test.count=1", "--", dir, moment)
			out, err := writer.StdoutPipe()
			if err != nil {
				t.Fatal(err)
			}
			if err := writer.Start(); err != nil {
				t.Fatal(err)
			}
			said := bufio.NewScanner(out)
			reached := false
			for said.Scan() {
				if strings.TrimSpace(said.Text()) == moment {
					reached = true
					break
				}
			}
			_ = writer.Process.Signal(syscall.SIGKILL)
			_ = writer.Wait()
			if !reached {
				t.Fatalf("the writer never reached %s", moment)
			}
			if moment == "between" {
				listed := names(t, dir)
				if _, _, err := Read(context.Background(), folder, nil); code(err) != contract.Closed.Code {
					t.Fatalf("a read with no engine took a memory its killed writer never folded in, or refused it as %v", err)
				}
				if after := names(t, dir); after != listed {
					t.Fatalf("a refused read left the folder holding %s, where it held %s", after, listed)
				}
			}
			shelf := open(t, folder, nil)
			var integrity string
			if err := shelf.db.QueryRow("PRAGMA integrity_check").Scan(&integrity); err != nil || integrity != "ok" {
				t.Fatalf("the memory is not whole: %q, %v", integrity, err)
			}
			kept, _ := shelf.List(context.Background(), "probe.kept")
			partial, _ := shelf.List(context.Background(), "probe.partial")
			if len(kept) != 100 || len(partial) != 0 || number(t, shelf) != 0 {
				t.Fatalf("after the kill: %d kept, %d of the step, shape %d", len(kept), len(partial), number(t, shelf))
			}
			for i, row := range kept {
				if want := "kind: probe\nn: " + strconv.Itoa(i) + "\n"; string(row.Document) != want {
					t.Fatalf("a finished write was changed: %s is %q, want %q", row.Key, row.Document, want)
				}
			}
		})
	}
}
