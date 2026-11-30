package specs_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	"spwn.sh/primitives/journal"
	"spwn.sh/primitives/journal/contract"
	"spwn.sh/primitives/journal/internal/application"
)

var noon = time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)

type closed struct{ record.Shelf }

func (closed) List(context.Context, string) ([]record.Row, error) {
	return nil, errors.New("the memory is not open")
}

var (
	refused = failure.Mode{Code: "machine.no-machine", Type: failure.NotFound, When: "no machine of that name"}
	broke   = failure.Mode{Code: "machine.start-failed", Type: failure.Failed, When: "it did not start"}
	waits   = failure.Mode{Code: "command.needs-confirmation", Type: failure.NeedsConfirmation, When: "it waits for the word"}
)

// invariant: every declared outcome of every call of the journal, once, through the command derived from its
// declaration, on a shelf of the memory. What the command answers is exact.
func TestEveryDeclaredOutcomeOfTheJournal(t *testing.T) {
	ctx := context.Background()
	now := noon
	kept := journal.Compose(record.InProcess(), func() time.Time { return now })
	for _, act := range []struct {
		at   time.Time
		name string
		err  error
	}{
		{noon.Add(-3 * time.Hour), "machine.start", nil},
		{noon.Add(-time.Hour), "machine.delete", refused.Of("lab")},
		{noon.Add(-time.Minute), "machine.start", broke.Because("dev", errors.New("tart said no"))},
		{noon, "machine.delete", waits.Of("dev")},
	} {
		now = act.at
		if err := kept.Keep(ctx, act.name, act.err); err != nil {
			t.Fatalf("keeping %s: %v", act.name, err)
		}
	}
	now = noon
	unread := journal.Compose(closed{}, func() time.Time { return noon })
	outcomes := []struct {
		call, outcome string
		journal       journal.Journal
		args          []string
		exit          failure.Exit
		answered      string
		refused       string
	}{
		{"journal.show", "done", kept, []string{"journal", "show"}, 0,
			`{"lines":[{"at":"2026-11-30T09:00:00Z","call":"machine.start","outcome":"done"},{"at":"2026-11-30T11:00:00Z","call":"machine.delete","outcome":"refused","failure":"machine.no-machine"},{"at":"2026-11-30T11:59:00Z","call":"machine.start","outcome":"failed","failure":"machine.start-failed"}],"damaged":[]}` + "\n", ""},
		{"journal.show", "done, since an hour", kept, []string{"journal", "show", "--since", "1h"}, 0,
			`{"lines":[{"at":"2026-11-30T11:00:00Z","call":"machine.delete","outcome":"refused","failure":"machine.no-machine"},{"at":"2026-11-30T11:59:00Z","call":"machine.start","outcome":"failed","failure":"machine.start-failed"}],"damaged":[]}` + "\n", ""},
		{"journal.show", "journal.bad-since", kept, []string{"journal", "show", "--since", "1w"}, 2, "", "journal.bad-since: 1w"},
		{"journal.show", "journal.unread", unread, []string{"journal", "show"}, 1, "", "journal.unread: the journal: the memory is not open"},
		{"journal.kept", "done", kept, []string{"journal", "kept"}, 0, `{"lines":10000,"days":30}` + "\n", ""},
	}
	proven := map[string]bool{}
	for _, o := range outcomes {
		exit, answered, said := command.Program{Name: "spwn", Calls: o.journal.Calls}.Told(ctx, o.args)
		if exit != o.exit || answered != o.answered || said != o.refused {
			t.Errorf("%s, %s:\n exit %d, want %d\n answered %q\n     want %q\n refused %q\n    want %q", o.call, o.outcome, exit, o.exit, answered, o.answered, said, o.refused)
		}
		proven[o.call+" "+o.outcome] = true
	}
	for _, handler := range kept.Calls {
		meta := handler.Meta()
		if !proven[meta.Name+" done"] {
			t.Errorf("%s has no specification of its success", meta.Name)
		}
		for _, mode := range meta.Errors {
			if !proven[meta.Name+" "+string(mode.Code)] {
				t.Errorf("%s declares %s and no specification proves it", meta.Name, mode.Code)
			}
		}
	}
}

// invariant: an act is one row of the memory, and what the call was handed never reaches it: not an argument, not a
// secret, not the sentence of a failure that quotes them.
func TestALineHoldsNothingTheCallWasHanded(t *testing.T) {
	ctx := context.Background()
	shelf := record.InProcess()
	kept := journal.Compose(shelf, func() time.Time { return noon })
	handed := []string{"a-token-it-was-handed", "--password=handed", "a-key-it-was-handed", "a/path/it/was/handed"}
	for i, secret := range handed {
		var err error
		switch i % 3 {
		case 1:
			err = refused.Because(secret, errors.New("refused "+secret))
		case 2:
			err = broke.Because("dev "+secret, errors.New(secret))
		}
		if err := kept.Keep(ctx, "machine.start", err); err != nil {
			t.Fatal(err)
		}
	}
	rows, err := shelf.All(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != len(handed) {
		t.Fatalf("%d acts kept %d rows", len(handed), len(rows))
	}
	for _, row := range rows {
		if row.Store != contract.Lines.Name {
			t.Errorf("a line was kept in %s", row.Store)
		}
		for _, secret := range handed {
			if strings.Contains(string(row.Document), secret) || strings.Contains(row.Key, secret) {
				t.Errorf("the row %s holds what the call was handed: %s", row.Key, row.Document)
			}
		}
	}
}

// invariant: the journal is kept through a reset, and bounded: it never holds more than its lines nor one older than
// its days, beyond what one pass in many leaves.
func TestTheJournalIsKeptAndBounded(t *testing.T) {
	if contract.Lines.Keeping != record.Kept {
		t.Errorf("the journal is %s: a reset would reach it", contract.Lines.Keeping)
	}
	old, young := noon.Add(-(contract.Days+1)*24*time.Hour), noon.Add(-time.Hour)
	keys := []string{application.Key(old, 0), application.Key(young, 1), application.Key(noon, 2)}
	if forgotten := application.Forgotten(noon, keys); len(forgotten) != 1 || forgotten[0] != keys[0] {
		t.Errorf("of a line past its days and two within: forgot %v", forgotten)
	}
	many := make([]string, contract.Keeps+3)
	for i := range many {
		many[i] = application.Key(young, uint64(i))
	}
	if forgotten := application.Forgotten(noon, many); len(forgotten) != 3 || forgotten[2] != many[2] {
		t.Errorf("of %d lines, forgot %d: %v", len(many), len(forgotten), forgotten)
	}
	ctx := context.Background()
	shelf := record.InProcess()
	now := old
	kept := journal.Compose(shelf, func() time.Time { return now })
	if err := kept.Keep(ctx, "machine.start", nil); err != nil {
		t.Fatal(err)
	}
	now = noon
	var acts error
	for range 256 {
		acts = errors.Join(acts, kept.Keep(ctx, "machine.start", nil))
	}
	if acts != nil {
		t.Fatal(acts)
	}
	rows, err := shelf.List(ctx, contract.Lines.Name)
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 256 || strings.HasPrefix(rows[0].Key, old.Format("2006-01-02")) {
		t.Errorf("after a line past its days and 256 acts, %d rows are kept, the first %s", len(rows), rows[0].Key)
	}
}
