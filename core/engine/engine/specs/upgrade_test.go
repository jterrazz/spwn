package specs_test

import (
	"context"
	"errors"
	"os"
	"reflect"
	"testing"

	"spwn.sh/core/engine/memory"
	remembered "spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/migrations"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
)

// value: the steps a released memory file may already stand at, each number with the shapes it brought, as the
// base of the devices lot shipped them; a number never changes what it brings.
var released = []map[string]string{
	{"extensions.switches": "576b7bc137905e75"},
	{"journal.lines": "2c7cc6bb1f1dffb7"},
}

func opened(t *testing.T, folder string, chain []remembered.Step) (record.Shelf, func(), error) {
	t.Helper()
	held, err := os.Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	given := memory.Compose(memory.Given{Chain: chain})
	closed, err := given.Open(context.Background(), int(held.Fd()))
	if err != nil {
		_ = held.Close()
		return nil, nil, err
	}
	return given.Shelf, func() {
		if err := closed(); err != nil {
			t.Error(err)
		}
		_ = held.Close()
	}, nil
}

func TestAMemoryAtTheLastReleasedStepIsUpgradedWithNothingLost(t *testing.T) {
	ctx := context.Background()
	chain := migrations.Chain()
	if len(chain) <= len(released) {
		t.Fatalf("the chain has %d steps, none past the %d released", len(chain), len(released))
	}
	for i, shapes := range released {
		if chain[i].Number != i+1 || !reflect.DeepEqual(chain[i].Shapes, shapes) {
			t.Fatalf("step %d brings %v, and a released file at it holds %v", i+1, chain[i].Shapes, shapes)
		}
	}
	folder := t.TempDir()
	t.Chdir(folder)
	shelf, closed, err := opened(t, folder, chain[:len(released)])
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range []record.Row{
		{Store: "extensions.switches", Key: "dev/activity", Document: []byte(`{"kind":"extension-switch","on":false}`)},
		{Store: "journal.lines", Key: "0000000001", Document: []byte(`{"kind":"journal-line","says":"the engine started"}`)},
	} {
		if err := shelf.Put(ctx, row.Store, row.Key, row.Document); err != nil {
			t.Fatal(err)
		}
	}
	before, err := shelf.All(ctx)
	if err != nil {
		t.Fatal(err)
	}
	closed()
	shelf, closed, err = opened(t, folder, chain)
	if err != nil {
		t.Fatalf("the memory of the last released step is not opened by this build: %v", err)
	}
	after, err := shelf.All(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(before, after) {
		t.Fatalf("the upgrade changed the memory:\nbefore %q\nafter  %q", before, after)
	}
	closed()
	_, _, err = opened(t, folder, chain[:len(released)])
	var refused *failure.Error
	if !errors.As(err, &refused) || refused.Mode.Code != remembered.Newer.Code {
		t.Fatalf("the released build opened the upgraded memory: %v", err)
	}
}
