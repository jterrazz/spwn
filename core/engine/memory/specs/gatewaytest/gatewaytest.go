package gatewaytest

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"strconv"
	"sync"
	"testing"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
)

// value: what a suite is handed: a shelf of its own, empty, for each case.
type Opened func(t *testing.T) record.Shelf

// invariant: every shelf the program can be handed passes these cases, the in-memory one and the database alike, so
// a brick proved on one is proved on the other.
func Run(t *testing.T, open Opened) {
	cases := []struct {
		name string
		run  func(t *testing.T, ctx context.Context, shelf record.Shelf)
	}{
		{"a document written is read back by its key, byte for byte", readBack},
		{"a list holds its own store alone, sorted by key", sorted},
		{"a document written again replaces the one before", replaced},
		{"two writers at once lose no record", noLoss},
		{"two amends of one record never interleave", noInterleave},
		{"an amend whose change fails writes nothing", failedAmend},
		{"a delete removes one record, and a delete of nothing is no error", deleted},
		{"emptying stores leaves every other store whole", emptied},
		{"a rekey moves the row of each store named, its document changed, and no other", rekeyed},
		{"a rekey onto a key held, or whose change fails, moves nothing", rekeyRefused},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) { c.run(t, context.Background(), open(t)) })
	}
}

func put(t *testing.T, ctx context.Context, shelf record.Shelf, store, key, document string) {
	t.Helper()
	if err := shelf.Put(ctx, store, key, []byte(document)); err != nil {
		t.Fatalf("put %s/%s: %v", store, key, err)
	}
}

func listed(t *testing.T, ctx context.Context, shelf record.Shelf, store string) []string {
	t.Helper()
	rows, err := shelf.List(ctx, store)
	if err != nil {
		t.Fatalf("list %s: %v", store, err)
	}
	keys := make([]string, len(rows))
	for i, row := range rows {
		if row.Store != store {
			t.Fatalf("list %s answered a row of %s", store, row.Store)
		}
		keys[i] = row.Key + "=" + string(row.Document)
	}
	return keys
}

func same(t *testing.T, got, want []string) {
	t.Helper()
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func readBack(t *testing.T, ctx context.Context, shelf record.Shelf) {
	written := []byte("kind: probe\nsays: \"two\\nlines\"\n\x00tail")
	if err := shelf.Put(ctx, "probe.one", "a", written); err != nil {
		t.Fatal(err)
	}
	read, found, err := shelf.Get(ctx, "probe.one", "a")
	if err != nil || !found || !bytes.Equal(read, written) {
		t.Fatalf("read %q, %v, %v; want %q", read, found, err, written)
	}
	if _, found, err := shelf.Get(ctx, "probe.one", "b"); err != nil || found {
		t.Fatalf("a key never written was found (%v) or refused: %v", found, err)
	}
	if _, found, err := shelf.Get(ctx, "probe.two", "a"); err != nil || found {
		t.Fatalf("a key of another store was found (%v) or refused: %v", found, err)
	}
}

func sorted(t *testing.T, ctx context.Context, shelf record.Shelf) {
	for _, key := range []string{"m", "b", "z", "a"} {
		put(t, ctx, shelf, "probe.one", key, key)
	}
	put(t, ctx, shelf, "probe.two", "c", "other")
	put(t, ctx, shelf, "probe.a", "Z", "upper")
	same(t, listed(t, ctx, shelf, "probe.one"), []string{"a=a", "b=b", "m=m", "z=z"})
	same(t, listed(t, ctx, shelf, "probe.two"), []string{"c=other"})
	same(t, listed(t, ctx, shelf, "probe.none"), []string{})
	rows, err := shelf.All(ctx)
	if err != nil {
		t.Fatal(err)
	}
	every := make([]string, len(rows))
	for i, row := range rows {
		every[i] = row.Store + "/" + row.Key
	}
	same(t, every, []string{"probe.a/Z", "probe.one/a", "probe.one/b", "probe.one/m", "probe.one/z", "probe.two/c"})
}

func replaced(t *testing.T, ctx context.Context, shelf record.Shelf) {
	put(t, ctx, shelf, "probe.one", "a", "first")
	put(t, ctx, shelf, "probe.one", "a", "second")
	same(t, listed(t, ctx, shelf, "probe.one"), []string{"a=second"})
}

func noLoss(t *testing.T, ctx context.Context, shelf record.Shelf) {
	const writers = 40
	var wg sync.WaitGroup
	failed := make(chan error, writers)
	for i := range writers {
		wg.Go(func() {
			if err := shelf.Put(ctx, "probe.one", fmt.Sprintf("k%02d", i), []byte(strconv.Itoa(i))); err != nil {
				failed <- err
			}
		})
	}
	wg.Wait()
	close(failed)
	for err := range failed {
		t.Fatal(err)
	}
	if got := len(listed(t, ctx, shelf, "probe.one")); got != writers {
		t.Fatalf("%d records of %d were kept", got, writers)
	}
}

func noInterleave(t *testing.T, ctx context.Context, shelf record.Shelf) {
	const amends = 40
	var wg sync.WaitGroup
	failed := make(chan error, amends)
	for range amends {
		wg.Go(func() {
			err := shelf.Amend(ctx, "probe.one", "count", func(current []byte, found bool) ([]byte, error) {
				n := 0
				if found {
					n, _ = strconv.Atoi(string(current))
				}
				return []byte(strconv.Itoa(n + 1)), nil
			})
			if err != nil {
				failed <- err
			}
		})
	}
	wg.Wait()
	close(failed)
	for err := range failed {
		t.Fatal(err)
	}
	same(t, listed(t, ctx, shelf, "probe.one"), []string{"count=" + strconv.Itoa(amends)})
}

func failedAmend(t *testing.T, ctx context.Context, shelf record.Shelf) {
	put(t, ctx, shelf, "probe.one", "a", "before")
	refused := errors.New("refused")
	err := shelf.Amend(ctx, "probe.one", "a", func([]byte, bool) ([]byte, error) { return nil, refused })
	if !errors.Is(err, refused) {
		t.Fatalf("the change's own error was not answered: %v", err)
	}
	err = shelf.Amend(ctx, "probe.one", "b", func([]byte, bool) ([]byte, error) { return nil, refused })
	if !errors.Is(err, refused) {
		t.Fatalf("the change's own error was not answered: %v", err)
	}
	same(t, listed(t, ctx, shelf, "probe.one"), []string{"a=before"})
}

func deleted(t *testing.T, ctx context.Context, shelf record.Shelf) {
	put(t, ctx, shelf, "probe.one", "a", "a")
	put(t, ctx, shelf, "probe.one", "b", "b")
	if err := shelf.Delete(ctx, "probe.one", "a"); err != nil {
		t.Fatal(err)
	}
	if err := shelf.Delete(ctx, "probe.one", "never"); err != nil {
		t.Fatalf("a delete of nothing refused: %v", err)
	}
	same(t, listed(t, ctx, shelf, "probe.one"), []string{"b=b"})
}

func emptied(t *testing.T, ctx context.Context, shelf record.Shelf) {
	put(t, ctx, shelf, "probe.one", "a", "a")
	put(t, ctx, shelf, "probe.two", "b", "b")
	put(t, ctx, shelf, "probe.kept", "c", "c")
	if err := shelf.Empty(ctx, "probe.one", "probe.two"); err != nil {
		t.Fatal(err)
	}
	same(t, listed(t, ctx, shelf, "probe.one"), []string{})
	same(t, listed(t, ctx, shelf, "probe.two"), []string{})
	same(t, listed(t, ctx, shelf, "probe.kept"), []string{"c=c"})
}

func rekeyed(t *testing.T, ctx context.Context, shelf record.Shelf) {
	put(t, ctx, shelf, "probe.one", "old", "one")
	put(t, ctx, shelf, "probe.two", "old", "two")
	put(t, ctx, shelf, "probe.kept", "old", "kept")
	put(t, ctx, shelf, "probe.one", "other", "other")
	err := shelf.Rekey(ctx, "old", "new", []string{"probe.one", "probe.two", "probe.none"}, func(store string, current []byte) ([]byte, error) {
		return append(current, []byte("@"+store)...), nil
	})
	if err != nil {
		t.Fatal(err)
	}
	same(t, listed(t, ctx, shelf, "probe.one"), []string{"new=one@probe.one", "other=other"})
	same(t, listed(t, ctx, shelf, "probe.two"), []string{"new=two@probe.two"})
	same(t, listed(t, ctx, shelf, "probe.kept"), []string{"old=kept"})
	same(t, listed(t, ctx, shelf, "probe.none"), []string{})
}

func rekeyRefused(t *testing.T, ctx context.Context, shelf record.Shelf) {
	put(t, ctx, shelf, "probe.one", "old", "one")
	put(t, ctx, shelf, "probe.two", "old", "two")
	put(t, ctx, shelf, "probe.two", "new", "held")
	unchanged := func(string, []byte) ([]byte, error) { return []byte("moved"), nil }
	var held *failure.Error
	if err := shelf.Rekey(ctx, "old", "new", []string{"probe.one", "probe.two"}, unchanged); !errors.As(err, &held) || held.Mode.Code != record.Held.Code {
		t.Fatalf("a rekey onto a key held was not refused as held: %v", err)
	}
	same(t, listed(t, ctx, shelf, "probe.one"), []string{"old=one"})
	same(t, listed(t, ctx, shelf, "probe.two"), []string{"new=held", "old=two"})
	refused := errors.New("refused")
	failing := func(store string, current []byte) ([]byte, error) {
		if store == "probe.two" {
			return nil, refused
		}
		return current, nil
	}
	if err := shelf.Rekey(ctx, "old", "fresh", []string{"probe.one", "probe.two"}, failing); !errors.Is(err, refused) {
		t.Fatalf("the change's own error was not answered: %v", err)
	}
	same(t, listed(t, ctx, shelf, "probe.one"), []string{"old=one"})
	same(t, listed(t, ctx, shelf, "probe.two"), []string{"new=held", "old=two"})
}
