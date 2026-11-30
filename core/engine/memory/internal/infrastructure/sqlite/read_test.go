package sqlite

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/engine/memory/contract"
)

func TestAReadOfAFolderWithNoMemoryFindsNothingAndMakesNothing(t *testing.T) {
	dir, folder := held(t)
	shelf, found, err := Read(context.Background(), folder, nil)
	if err != nil || found || shelf != nil {
		t.Fatalf("a read with no memory answered %v, %v, %v", shelf, found, err)
	}
	if entries, _ := os.ReadDir(dir); len(entries) != 0 {
		t.Fatalf("a read made %v", entries)
	}
}

func TestAReadSeesWhatTheEngineKeptAndWritesNothing(t *testing.T) {
	dir, folder := held(t)
	ctx := context.Background()
	kept := open(t, folder, nil)
	if err := kept.Put(ctx, "probe.one", "a", []byte("kept")); err != nil {
		t.Fatal(err)
	}
	if err := kept.Close(); err != nil {
		t.Fatal(err)
	}
	before, _ := os.ReadFile(filepath.Join(dir, File))
	listed := names(t, dir)
	shelf, found, err := Read(ctx, folder, nil)
	if err != nil || !found {
		t.Fatalf("a read answered %v, %v", found, err)
	}
	defer shelf.Close()
	rows, err := shelf.All(ctx)
	if err != nil || len(rows) != 1 || string(rows[0].Document) != "kept" {
		t.Fatalf("the read saw %v, %v", rows, err)
	}
	if err := shelf.Put(ctx, "probe.one", "b", []byte("written")); err == nil {
		t.Fatal("a read wrote")
	}
	if err := shelf.Empty(ctx, "probe.one"); err == nil {
		t.Fatal("a read emptied")
	}
	if after, _ := os.ReadFile(filepath.Join(dir, File)); !bytes.Equal(before, after) {
		t.Fatal("a read changed the memory")
	}
	_ = shelf.Close()
	if after := names(t, dir); after != listed {
		t.Fatalf("a read left its folder holding %s, where it held %s", after, listed)
	}
	again := open(t, folder, nil)
	if read, found, err := again.Get(ctx, "probe.one", "a"); err != nil || !found || string(read) != "kept" {
		t.Fatalf("the engine opened after a read found %q, %v, %v", read, found, err)
	}
}

func TestAReadRefusesWhatTheEngineRefuses(t *testing.T) {
	cases := map[string]struct {
		planted func(t *testing.T, dir, other string)
		code    string
	}{
		"a link at the memory": {func(t *testing.T, dir, other string) {
			if err := os.Symlink(other, filepath.Join(dir, File)); err != nil {
				t.Fatal(err)
			}
		}, string(contract.Foreign.Code)},
		"a link where the database keeps its index of the log": {func(t *testing.T, dir, other string) {
			if err := os.Symlink(other, filepath.Join(dir, File+"-shm")); err != nil {
				t.Fatal(err)
			}
		}, string(contract.Foreign.Code)},
		"a memory others may read": {func(t *testing.T, dir, _ string) {
			if err := os.WriteFile(filepath.Join(dir, File), nil, 0o644); err != nil {
				t.Fatal(err)
			}
		}, string(contract.Foreign.Code)},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			dir, folder := held(t)
			other := filepath.Join(t.TempDir(), "another.db")
			if err := os.WriteFile(other, []byte("theirs"), 0o600); err != nil {
				t.Fatal(err)
			}
			c.planted(t, dir, other)
			if _, _, err := Read(context.Background(), folder, nil); string(code(err)) != c.code {
				t.Fatalf("read, or refused as %v", err)
			}
		})
	}
}

func TestAReadOfAMemoryWithWritesNotFoldedInIsRefusedAndMakesNothing(t *testing.T) {
	for _, left := range []string{File + "-wal", File + "-journal"} {
		t.Run(left, func(t *testing.T) {
			dir, folder := held(t)
			_ = open(t, folder, nil).Close()
			if err := os.WriteFile(filepath.Join(dir, left), []byte("unfolded"), 0o600); err != nil {
				t.Fatal(err)
			}
			listed := names(t, dir)
			if _, _, err := Read(context.Background(), folder, nil); code(err) != contract.Closed.Code {
				t.Fatalf("read a memory beside %s, or refused it as %v", left, err)
			}
			if after := names(t, dir); after != listed {
				t.Fatalf("a refused read left its folder holding %s, where it held %s", after, listed)
			}
		})
	}
}

func names(t *testing.T, dir string) string {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	var listed []string
	for _, entry := range entries {
		listed = append(listed, entry.Name())
	}
	return strings.Join(listed, " ")
}

func TestAReadOfANewerMemoryIsRefused(t *testing.T) {
	_, folder := held(t)
	shelf := open(t, folder, []contract.Step{step(1, "renames", renamed)})
	_ = shelf.Close()
	if _, _, err := Read(context.Background(), folder, nil); code(err) != contract.Newer.Code {
		t.Fatalf("an older build read a newer memory, or refused it as %v", err)
	}
}

func TestAReadOnlyInTheFolderItHolds(t *testing.T) {
	_, folder := held(t)
	_ = open(t, folder, nil).Close()
	t.Chdir(t.TempDir())
	if _, _, err := Read(context.Background(), folder, nil); code(err) != contract.Foreign.Code {
		t.Fatalf("read from another folder, or refused as %v", err)
	}
}
