package domain_test

import (
	"errors"
	"strings"
	"testing"

	memory "spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/migrations/contract"
	"spwn.sh/core/engine/migrations/internal/domain"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

type probe struct{ Says, Since string }

func described(keys ...string) schema.Document[probe] {
	return schema.Document[probe]{Kind: "probe", Address: "docs/reference/probe.md", Root: schema.Object("a probe", "one thing it says", func(p *probe, f *schema.Fields) {
		schema.Required(f, keys[0], &p.Says, schema.String(), "what it says", schema.Label)
		schema.Optional(f, keys[1], &p.Since, schema.String(), "since when", schema.Label)
	})}
}

func refused(t *testing.T, err error, says string) {
	t.Helper()
	var e *failure.Error
	if !errors.As(err, &e) || e.Mode.Code != contract.Owed.Code || !strings.Contains(e.Subject, says) {
		t.Fatalf("answered %v, not %s saying %q", err, contract.Owed.Code, says)
	}
}

func TestAKeptStoreWithNoStepIsRefused(t *testing.T) {
	kept := record.Declare("probe.kept", record.Kept, described("says", "since"))
	refused(t, domain.Owed([]record.Store{kept}, nil), "probe.kept: kept, and no step names it")
}

func TestAKeptStoreWhoseShapeMovedSinceItsStepIsRefused(t *testing.T) {
	before := record.Declare("probe.kept", record.Kept, described("says", "since"))
	moved := record.Declare("probe.kept", record.Kept, described("says", "from"))
	chain := []memory.Step{{Number: 1, Says: "keeps probes", Shapes: map[string]string{"probe.kept": domain.Print(before.Document)}}}
	if err := domain.Owed([]record.Store{before}, chain); err != nil {
		t.Fatalf("a kept store named by its step was refused: %v", err)
	}
	refused(t, domain.Owed([]record.Store{moved}, chain), "the last step that names it says")
}

func TestAStoreTheProgramFillsAgainOwesNoStep(t *testing.T) {
	refillable := record.Declare("probe.seen", record.Refillable, described("says", "since"))
	if err := domain.Owed([]record.Store{refillable}, nil); err != nil {
		t.Fatalf("a refillable store was refused: %v", err)
	}
}

func TestTheStepsAreNumberedFromOneWithNoGap(t *testing.T) {
	refused(t, domain.Owed(nil, []memory.Step{{Number: 1}, {Number: 3}}), "step 3 is not numbered 2")
}
