package specs_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"spwn.sh/core/engine/memory/specs/fake"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

type probe struct {
	Says string
}

var described = schema.Document[probe]{
	Kind:    "probe",
	Address: "docs/reference/probe.md",
	Root: schema.Object("a probe", "one thing it says", func(p *probe, f *schema.Fields) {
		schema.Required(f, "says", &p.Says, schema.String(schema.NonEmpty()), "what it says", schema.Label)
	}),
}

var store = record.Declare("probe.says", record.Refillable, described)

func book() (record.Book[probe], *fake.Shelf) {
	shelf := fake.New()
	return record.Open(store, described, shelf), shelf
}

func code(err error) failure.Code {
	var e *failure.Error
	if errors.As(err, &e) {
		return e.Mode.Code
	}
	return ""
}

func TestADocumentThatDoesNotFitItsDescriptionIsRefusedAndNothingIsWritten(t *testing.T) {
	ctx := context.Background()
	b, shelf := book()
	for _, unfit := range []string{"kind: probe\n", "kind: probe\nsays: hi\nsecret: x\n", "kind: other\nsays: hi\n", "{"} {
		if err := b.Put(ctx, "a", []byte(unfit)); code(err) != record.Unfit.Code {
			t.Fatalf("%q was answered %v, not %s", unfit, err, record.Unfit.Code)
		}
	}
	if rows, _ := shelf.List(ctx, store.Name); len(rows) != 0 {
		t.Fatalf("a refused document was written: %v", rows)
	}
	if err := b.Put(ctx, "a", []byte("kind: probe\nsays: hi\n")); err != nil {
		t.Fatal(err)
	}
	read, found, err := b.Get(ctx, "a")
	if err != nil || !found || read.Says != "hi" {
		t.Fatalf("read %+v, %v, %v", read, found, err)
	}
}

func TestADamagedDocumentIsSkippedByAListingAndNamed(t *testing.T) {
	ctx := context.Background()
	b, shelf := book()
	shelf.Plant(store.Name, "a", []byte("kind: probe\nsays: one\n"))
	shelf.Plant(store.Name, "b", []byte("kind: probe\nsays: two\nwritten-by: a newer build\n"))
	shelf.Plant(store.Name, "c", []byte("kind: probe\nsays: three\n"))
	entries, damaged, err := b.List(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if got := fmt.Sprint(entries, damaged); got != "[{a {one}} {c {three}}] [b]" {
		t.Fatalf("listed %s", got)
	}
	if _, found, err := b.Get(ctx, "b"); found || code(err) != record.Damaged.Code {
		t.Fatalf("a damaged document was read: %v, %v", found, err)
	}
}

func TestADamagedDocumentIsNeverWrittenOver(t *testing.T) {
	ctx := context.Background()
	b, shelf := book()
	newer := []byte("kind: probe\nsays: two\nwritten-by: a newer build\n")
	shelf.Plant(store.Name, "b", newer)
	err := b.Amend(ctx, "b", func(probe, bool) ([]byte, error) { return []byte("kind: probe\nsays: over\n"), nil })
	if code(err) != record.Damaged.Code {
		t.Fatalf("an amend over a damaged document answered %v", err)
	}
	if kept, _, _ := shelf.Get(ctx, store.Name, "b"); string(kept) != string(newer) {
		t.Fatalf("the damaged document was written over: %q", kept)
	}
}

func TestAnAmendThatAnswersAnUnfitDocumentWritesNothing(t *testing.T) {
	ctx := context.Background()
	b, shelf := book()
	if err := b.Put(ctx, "a", []byte("kind: probe\nsays: before\n")); err != nil {
		t.Fatal(err)
	}
	err := b.Amend(ctx, "a", func(current probe, found bool) ([]byte, error) {
		if !found || current.Says != "before" {
			t.Fatalf("the amend was handed %+v, %v", current, found)
		}
		return []byte("kind: probe\nsays: ''\n"), nil
	})
	if code(err) != record.Unfit.Code {
		t.Fatalf("an unfit amend answered %v", err)
	}
	if kept, _, _ := shelf.Get(ctx, store.Name, "a"); string(kept) != "kind: probe\nsays: before\n" {
		t.Fatalf("an unfit amend was written: %q", kept)
	}
}

func TestAStoreThatCannotBeJudgedIsRefusedWhenItIsDeclared(t *testing.T) {
	for name, declare := range map[string]func(){
		"a name of no noun":    func() { record.Declare("says", record.Kept, described) },
		"a keeping of no kind": func() { record.Declare("probe.says", record.Keeping("forever"), described) },
		"a book of another":    func() { record.Open(store, schema.Document[probe]{Kind: "other", Root: described.Root}, fake.New()) },
	} {
		t.Run(name, func(t *testing.T) {
			defer func() {
				if recover() == nil {
					t.Fatal("it was declared")
				}
			}()
			declare()
		})
	}
}
