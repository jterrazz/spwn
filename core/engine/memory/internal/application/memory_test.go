package application_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/memory/internal/application"
	"spwn.sh/core/engine/memory/specs/fake"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

type probe struct{ Says string }

var described = schema.Document[probe]{Kind: "probe", Address: "docs/reference/probe.md", Root: schema.Object("a probe", "one thing it says", func(p *probe, f *schema.Fields) {
	schema.Required(f, "says", &p.Says, schema.String(), "what it says", schema.Label)
})}

var (
	kept       = record.Declare("probe.kept", record.Kept, described)
	refillable = record.Declare("probe.seen", record.Refillable, described)
	mirrored   = record.Declare("probe.mirror", record.Refillable, described)
)

func code(err error) failure.Code {
	var e *failure.Error
	if errors.As(err, &e) {
		return e.Mode.Code
	}
	return ""
}

func planted() (application.Memory, *fake.Shelf) {
	shelf := fake.New()
	for _, store := range []string{kept.Name, refillable.Name, mirrored.Name, "probe.undeclared"} {
		shelf.Plant(store, "a", []byte(store))
	}
	return application.Memory{Stores: []record.Store{kept, refillable, mirrored}, Shelf: shelf}, shelf
}

func dumped(t *testing.T, m application.Memory, store string) string {
	t.Helper()
	dump, err := m.Dump(context.Background(), contract.DumpInput{Store: store})
	if err != nil {
		t.Fatal(err)
	}
	return fmt.Sprint(dump.Rows)
}

func TestADumpPrintsEveryRowOrTheRowsOfOneDeclaredStore(t *testing.T) {
	m, _ := planted()
	if got := dumped(t, m, ""); got != "[{probe.kept a probe.kept} {probe.mirror a probe.mirror} {probe.seen a probe.seen} {probe.undeclared a probe.undeclared}]" {
		t.Fatalf("the dump printed %s", got)
	}
	if got := dumped(t, m, kept.Name); got != "[{probe.kept a probe.kept}]" {
		t.Fatalf("the dump of one store printed %s", got)
	}
	if _, err := m.Dump(context.Background(), contract.DumpInput{Store: "probe.undeclared"}); code(err) != contract.NoStore.Code {
		t.Fatalf("a dump of a store no brick declares answered %v", err)
	}
}

func TestAResetEmptiesWhatTheProgramFillsAgainAndNothingElse(t *testing.T) {
	m, _ := planted()
	reset, err := m.Reset(context.Background(), contract.ResetInput{})
	if err != nil {
		t.Fatal(err)
	}
	if got := fmt.Sprint(reset.Emptied); got != "[probe.mirror probe.seen]" {
		t.Fatalf("the reset emptied %s", got)
	}
	if got := dumped(t, m, ""); got != "[{probe.kept a probe.kept} {probe.undeclared a probe.undeclared}]" {
		t.Fatalf("after a reset the memory holds %s", got)
	}
}

func TestEveryCallIsRefusedAsClosedUntilTheEngineHoldsTheMemory(t *testing.T) {
	held := &application.Held{}
	m := application.Memory{Stores: []record.Store{refillable}, Shelf: held}
	if _, err := m.Dump(context.Background(), contract.DumpInput{}); code(err) != contract.Closed.Code {
		t.Fatalf("a dump before the opening answered %v", err)
	}
	if _, err := m.Reset(context.Background(), contract.ResetInput{}); code(err) != contract.Closed.Code {
		t.Fatalf("a reset before the opening answered %v", err)
	}
	shelf := fake.New()
	shelf.Plant(refillable.Name, "a", []byte("seen"))
	held.Hold(shelf)
	if got := dumped(t, m, ""); got != "[{probe.seen a seen}]" {
		t.Fatalf("the held memory printed %s", got)
	}
	held.Hold(nil)
	if _, err := m.Dump(context.Background(), contract.DumpInput{}); code(err) != contract.Closed.Code {
		t.Fatalf("a dump after the closing answered %v", err)
	}
}
