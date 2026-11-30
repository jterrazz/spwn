package sqlite

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/memory/specs/gatewaytest"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
)

// value: a folder of the engine's own, held by a descriptor, that the test works in, as the engine does.
func held(t *testing.T) (string, int) {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "spwn-next")
	if err := os.Mkdir(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	return dir, hold(t, dir)
}

func hold(t *testing.T, dir string) int {
	t.Helper()
	folder, err := unix.Open(dir, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = unix.Close(folder) })
	t.Chdir(dir)
	return folder
}

func open(t *testing.T, folder int, chain []contract.Step) *Shelf {
	t.Helper()
	shelf, err := Open(context.Background(), folder, chain)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = shelf.Close() })
	return shelf
}

func code(err error) failure.Code {
	var e *failure.Error
	if errors.As(err, &e) {
		return e.Mode.Code
	}
	return ""
}

func number(t *testing.T, s *Shelf) int {
	t.Helper()
	var n int
	if err := s.db.QueryRow("PRAGMA user_version").Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestTheMemoryKeepsTheContractOfAShelf(t *testing.T) {
	gatewaytest.Run(t, func(t *testing.T) record.Shelf {
		_, folder := held(t)
		return open(t, folder, nil)
	})
}

func TestTheMemoryIsMadeAt0600InItsFolderAndNowhereElse(t *testing.T) {
	dir, folder := held(t)
	shelf := open(t, folder, nil)
	if err := shelf.Put(context.Background(), "probe.one", "a", []byte("a")); err != nil {
		t.Fatal(err)
	}
	info, err := os.Lstat(filepath.Join(dir, File))
	if err != nil || info.Mode().Perm() != 0o600 || !info.Mode().IsRegular() {
		t.Fatalf("the memory is %v, %v", info, err)
	}
	listing, _ := os.ReadDir(filepath.Dir(dir))
	if len(listing) != 1 {
		t.Fatalf("the memory wrote beside its folder: %v", listing)
	}
}

// invariant: each refusal leaves what stood at the memory's place as it was, to the byte, and writes nothing through it.
func TestTheMemoryRefusesWhatStandsAtItsPlaceAndIsNotItsOwn(t *testing.T) {
	cases := map[string]func(t *testing.T, dir, other string){
		"a link at the memory": func(t *testing.T, dir, other string) {
			if err := os.Symlink(other, filepath.Join(dir, File)); err != nil {
				t.Fatal(err)
			}
		},
		"a second name of another file": func(t *testing.T, dir, other string) {
			if err := os.Link(other, filepath.Join(dir, File)); err != nil {
				t.Fatal(err)
			}
		},
		"a link beside the memory, where the database writes its log": func(t *testing.T, dir, other string) {
			if err := os.Symlink(other, filepath.Join(dir, File+"-wal")); err != nil {
				t.Fatal(err)
			}
		},
		"a link where the database keeps its index of the log": func(t *testing.T, dir, other string) {
			if err := os.Symlink(other, filepath.Join(dir, File+"-shm")); err != nil {
				t.Fatal(err)
			}
		},
		"a memory others may read": func(t *testing.T, dir, _ string) {
			if err := os.WriteFile(filepath.Join(dir, File), nil, 0o644); err != nil {
				t.Fatal(err)
			}
		},
		"a folder at the memory's place": func(t *testing.T, dir, _ string) {
			if err := os.Mkdir(filepath.Join(dir, File), 0o700); err != nil {
				t.Fatal(err)
			}
		},
	}
	for name, planted := range cases {
		t.Run(name, func(t *testing.T) {
			dir, folder := held(t)
			other := filepath.Join(t.TempDir(), "another.db")
			kept := []byte("the bytes of another program's file")
			if err := os.WriteFile(other, kept, 0o600); err != nil {
				t.Fatal(err)
			}
			planted(t, dir, other)
			_, err := Open(context.Background(), folder, nil)
			if code(err) != contract.Foreign.Code {
				t.Fatalf("opened, or refused as %v", err)
			}
			if read, _ := os.ReadFile(other); !bytes.Equal(read, kept) {
				t.Fatalf("the other file was written: %q", read)
			}
		})
	}
}

func TestTheMemoryIsOpenedOnlyInTheFolderTheEngineWorksIn(t *testing.T) {
	_, folder := held(t)
	t.Chdir(t.TempDir())
	if _, err := Open(context.Background(), folder, nil); code(err) != contract.Foreign.Code {
		t.Fatalf("opened from another folder, or refused as %v", err)
	}
	if entries, _ := os.ReadDir("."); len(entries) != 0 {
		t.Fatalf("the folder the process works in was written: %v", entries)
	}
}

func step(n int, says string, change func(ctx context.Context, rows contract.Rows) error) contract.Step {
	return contract.Step{Number: n, Says: says, Change: change}
}

func renamed(ctx context.Context, rows contract.Rows) error {
	listed, err := rows.List(ctx, "probe.one")
	if err != nil {
		return err
	}
	for _, row := range listed {
		if err := rows.Put(ctx, "probe.one", row.Key, append([]byte("renamed "), row.Document...)); err != nil {
			return err
		}
	}
	return nil
}

func TestAMemoryOfANewerShapeIsRefusedAndNeverWrittenOver(t *testing.T) {
	dir, folder := held(t)
	shelf := open(t, folder, []contract.Step{step(1, "renames", renamed)})
	if err := shelf.Put(context.Background(), "probe.one", "a", []byte("a")); err != nil {
		t.Fatal(err)
	}
	if err := shelf.Close(); err != nil {
		t.Fatal(err)
	}
	before, _ := os.ReadFile(filepath.Join(dir, File))
	if _, err := Open(context.Background(), folder, nil); code(err) != contract.Newer.Code {
		t.Fatalf("an older build opened a newer memory, or refused it as %v", err)
	}
	if after, _ := os.ReadFile(filepath.Join(dir, File)); !bytes.Equal(before, after) {
		t.Fatal("a newer memory was written over")
	}
}

func TestTheChainRunsOnceOnACopyMadeBesideFirst(t *testing.T) {
	dir, folder := held(t)
	ctx := context.Background()
	first := open(t, folder, nil)
	for _, key := range []string{"a", "b"} {
		if err := first.Put(ctx, "probe.one", key, []byte(key)); err != nil {
			t.Fatal(err)
		}
	}
	_ = first.Close()
	chain := []contract.Step{step(1, "renames", renamed)}
	shelf := open(t, folder, chain)
	if got := number(t, shelf); got != 1 {
		t.Fatalf("the memory holds shape %d after the chain", got)
	}
	rows, _ := shelf.List(ctx, "probe.one")
	if len(rows) != 2 || string(rows[0].Document) != "renamed a" || string(rows[1].Document) != "renamed b" {
		t.Fatalf("the chain left %v", rows)
	}
	copied, err := sql.Open("sqlite", "file:"+filepath.Join(dir, Before(0))+"?mode=ro")
	if err != nil {
		t.Fatal(err)
	}
	defer copied.Close()
	var kept string
	if err := copied.QueryRow("SELECT group_concat(document, ',') FROM row WHERE store = 'probe.one'").Scan(&kept); err != nil || kept != "a,b" {
		t.Fatalf("the copy before the chain holds %q, %v", kept, err)
	}
	_ = shelf.Close()
	again := open(t, folder, chain)
	rows, _ = again.List(ctx, "probe.one")
	if string(rows[0].Document) != "renamed a" {
		t.Fatalf("the chain ran twice: %v", rows)
	}
}

func TestAStepThatFailsRollsBackEveryStepAndNamesItself(t *testing.T) {
	dir, folder := held(t)
	ctx := context.Background()
	first := open(t, folder, nil)
	if err := first.Put(ctx, "probe.one", "a", []byte("a")); err != nil {
		t.Fatal(err)
	}
	_ = first.Close()
	broken := errors.New("a document it cannot read")
	chain := []contract.Step{
		step(1, "renames", renamed),
		step(2, "reads what it cannot", func(context.Context, contract.Rows) error { return broken }),
	}
	_, err := Open(ctx, folder, chain)
	var e *failure.Error
	if !errors.As(err, &e) || e.Mode.Code != contract.StepFailed.Code || e.Subject != "step 2, reads what it cannot" || !errors.Is(err, broken) {
		t.Fatalf("the failed step answered %v", err)
	}
	if _, err := os.Lstat(filepath.Join(dir, Before(0))); err != nil {
		t.Fatalf("no copy was kept beside: %v", err)
	}
	shelf := open(t, folder, nil)
	if got := number(t, shelf); got != 0 {
		t.Fatalf("the memory holds shape %d after a failed chain", got)
	}
	if read, _, _ := shelf.Get(ctx, "probe.one", "a"); string(read) != "a" {
		t.Fatalf("the first step was kept: %q", read)
	}
}

// invariant: a reader of the memory while a write is in flight sees it as it was before that write, whole, and waits
// for nothing: the dump reads beside the writer, and a reader opened read-only from outside writes nothing.
func TestAReadWhileAWriteIsInFlightSeesTheMemoryBeforeIt(t *testing.T) {
	dir, folder := held(t)
	ctx := context.Background()
	shelf := open(t, folder, nil)
	if err := shelf.Put(ctx, "probe.one", "a", []byte("before")); err != nil {
		t.Fatal(err)
	}
	inside, release := make(chan struct{}), make(chan struct{})
	done := make(chan error, 1)
	go func() {
		done <- shelf.Amend(ctx, "probe.one", "a", func([]byte, bool) ([]byte, error) {
			close(inside)
			<-release
			return []byte("after"), nil
		})
	}()
	<-inside
	read, err := shelf.db.Conn(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var seen []byte
	if err := read.QueryRowContext(ctx, "SELECT document FROM row WHERE key = 'a'").Scan(&seen); err != nil || string(seen) != "before" {
		t.Fatalf("a read beside the write saw %q, %v", seen, err)
	}
	_ = read.Close()
	outside, err := sql.Open("sqlite", "file:"+filepath.Join(dir, File)+"?mode=ro&_pragma=busy_timeout(100)")
	if err != nil {
		t.Fatal(err)
	}
	defer outside.Close()
	if err := outside.QueryRow("SELECT document FROM row WHERE key = 'a'").Scan(&seen); err != nil || string(seen) != "before" {
		t.Fatalf("a reader from outside saw %q, %v", seen, err)
	}
	if _, err := outside.Exec("DELETE FROM row"); err == nil {
		t.Fatal("a reader opened read-only wrote")
	}
	close(release)
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	if after, _, _ := shelf.Get(ctx, "probe.one", "a"); string(after) != "after" {
		t.Fatalf("the write landed as %q", after)
	}
}

func TestTheRowsOfAStepAreTheRowsOfTheMemory(t *testing.T) {
	_, folder := held(t)
	ctx := context.Background()
	first := open(t, folder, nil)
	for i := range 3 {
		_ = first.Put(ctx, "probe.one", strconv.Itoa(i), []byte("x"))
	}
	_ = first.Close()
	shelf := open(t, folder, []contract.Step{step(1, "keeps one", func(ctx context.Context, rows contract.Rows) error {
		if err := rows.Delete(ctx, "probe.one", "0"); err != nil {
			return err
		}
		return rows.Put(ctx, "probe.two", "moved", []byte("y"))
	})})
	every, _ := shelf.All(ctx)
	got := ""
	for _, row := range every {
		got += row.Store + "/" + row.Key + " "
	}
	if got != "probe.one/1 probe.one/2 probe.two/moved " {
		t.Fatalf("the step left %s", got)
	}
}
