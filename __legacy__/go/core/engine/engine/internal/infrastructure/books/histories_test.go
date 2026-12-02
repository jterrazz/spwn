package books_test

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/engine/engine/internal/infrastructure/books"
	"spwn.sh/core/engine/engine/specs/gatewaytest"
	"spwn.sh/core/kernel/record"
)

func TestTheMemoryKeepsHistories(t *testing.T) {
	gatewaytest.Histories(t, func(*testing.T) gateway.Histories {
		return books.Open([]record.Store{books.Store("part.notes", "The notes a part took.")}, record.InProcess())
	})
}

// invariant: a history is a refillable store, one row a machine, judged by its description: a row that is not one
// is never read nor written over.
func TestAHistoryIsABookOfTheMemory(t *testing.T) {
	ctx := context.Background()
	store := books.Store("part.notes", "The notes a part took.")
	if store.Keeping != record.Refillable || store.Document.Describe().Says != "The notes a part took." {
		t.Errorf("the store of a history: %+v", store)
	}
	shelf := record.InProcess()
	histories := books.Open([]record.Store{store}, shelf)
	if err := histories.Append(ctx, "part.notes", "dev", []byte(`{"n":1}`), 3); err != nil {
		t.Fatal(err)
	}
	rows, err := shelf.All(ctx)
	if err != nil || len(rows) != 1 || rows[0].Store != "part.notes" || rows[0].Key != "dev" || string(rows[0].Document) != `{"kind":"history","documents":["{\"n\":1}"]}` {
		t.Errorf("the row of a history: %+v, %v", rows, err)
	}
	shelf.Plant("part.notes", "lab", []byte(`{"kind":"history","documents":[1]}`))
	if _, err := histories.Read(ctx, "part.notes", "lab"); err == nil || !strings.HasPrefix(err.Error(), "record.damaged: part.notes/lab") {
		t.Errorf("a damaged history was read: %v", err)
	}
	if err := histories.Append(ctx, "part.notes", "lab", []byte(`{"n":2}`), 3); err == nil {
		t.Error("a damaged history was written over")
	}
}
