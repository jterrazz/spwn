package specs_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"testing"

	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/infrastructure/outbound/data"
	"spwn.sh/app/cli/infrastructure/outbound/terminal"
	"spwn.sh/app/cli/presentation/presenter"
	"spwn.sh/app/cli/presentation/ui"
	life "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/page"
	machines "spwn.sh/core/machine/machine/contract"
	machinefile "spwn.sh/core/machine/machinefile/contract"
	journal "spwn.sh/primitives/journal/contract"
)

// value: one document of each presenter, by the call that answers it.
var documents = map[string]any{
	"machines.list":     machines.Fleet{Machines: []machines.Machine{{Name: "dev", State: "running"}, {Name: "lab", State: "stopped"}}},
	"machines.start":    machines.Machine{Name: "dev", State: "running"},
	"machinefile.plan":  machinefile.Plan{Machine: "dev", File: "Machinefile", Steps: []machinefile.Step{{Key: "greeting", Does: "greets", Run: "hello"}}},
	"machinefile.apply": machinefile.Applied{Machine: "dev", File: "Machinefile", Steps: []machinefile.Done{{Key: "greeting", Does: "greets", Output: "hello"}}},
	"journal.show": journal.Shown{
		Lines:   []journal.Line{{At: "2026-11-30T09:00:00Z", Call: "machine.start", Outcome: journal.Done}, {At: "2026-11-30T09:01:00Z", Call: "machine.delete", Outcome: journal.RefusedThen, Failure: "machine.no-machine"}},
		Damaged: []string{"2026-11-30T09:02:00.000000000Z/000002"},
	},
	"engine.notices": life.Notice{Kind: life.ActEnded, Title: "A long act ended", Body: "machines.create is done, after 4 min"},
	"engine.use":     life.Used{Terminal: "t1", Machine: "build", Before: "This Mac", Since: "2026-11-30T14:02:00Z"},
}

// value: a page of blocks, which the generic presenter draws whoever answers it.
var blocks = page.Document{Says: "ready", Blocks: []page.Block{page.Facts{Facts: []page.Fact{{Label: "greeting", Value: page.Text{Text: "hello"}}}}}}

var escapes = regexp.MustCompile("\x1b\\[[0-9;]*m")

// value: what a view holds, cell by cell in its order, which the plain form and the human one both carry.
func cells(view ui.View) []string {
	var held []string
	for _, block := range view.Blocks {
		switch b := block.(type) {
		case ui.Heading:
			held = append(held, b.Text.Text)
		case ui.Fields:
			for _, field := range b.Fields {
				held = append(held, field.Label, field.Value.Text)
			}
		case ui.Table:
			for _, row := range b.Rows {
				for _, cell := range row {
					held = append(held, cell.Text)
				}
			}
		case ui.Lines:
			for _, line := range b.Lines {
				held = append(held, line.Text)
			}
		case ui.Refusal:
			held = append(held, b.Says, b.Repair)
		}
	}
	return held
}

// value: every scalar of a document as JSON writes it, but the kind of a block or a cell and a yes or no, which say
// how it is drawn.
func scalars(of any) []string {
	switch v := of.(type) {
	case map[string]any:
		var all []string
		for key, inner := range v {
			if key != "kind" {
				all = append(all, scalars(inner)...)
			}
		}
		return all
	case []any:
		var all []string
		for _, inner := range v {
			all = append(all, scalars(inner)...)
		}
		return all
	case nil, bool:
		return nil
	default:
		return []string{fmt.Sprint(v)}
	}
}

func inOrder(said string, held []string) string {
	at := 0
	for _, text := range held {
		found := strings.Index(said[at:], text)
		if found < 0 {
			return text
		}
		at += found + len(text)
	}
	return ""
}

// invariant: one document is said three ways, and they say the same thing: the plain form and the human one, its
// escapes taken out, carry every cell of the view in its order, and every scalar of the `data` of `--json` is in both.
// It is proved of every presenter of the table, so a new one has its document here or fails.
func TestTheThreeFormsOfOneDocumentSayTheSame(t *testing.T) {
	type proved struct {
		call     string
		document any
	}
	every := []proved{{"example.read", blocks}}
	for _, call := range presenter.Calls() {
		document, has := documents[call]
		if !has {
			t.Errorf("%s: a presenter draws it, and no document of it is proved here", call)
			continue
		}
		every = append(every, proved{call, document})
	}
	for _, d := range every {
		view, drawn := presenter.Present(d.call, d.document)
		if !drawn {
			t.Errorf("%s: no presenter draws it", d.call)
			continue
		}
		var out bytes.Buffer
		data.JSON{Out: &out}.Answer(gateway.Answer{Call: d.call, Document: d.document})
		var envelope struct {
			Data any `json:"data"`
		}
		if err := json.Unmarshal(out.Bytes(), &envelope); err != nil {
			t.Fatalf("%s: --json is no envelope: %v", d.call, err)
		}
		plain := terminal.Write(terminal.Pipe, view)
		human := escapes.ReplaceAllString(terminal.Write(terminal.Person, view), "")
		for form, said := range map[string]string{"plain": plain, "human": human} {
			if missed := inOrder(said, cells(view)); missed != "" {
				t.Errorf("%s: the %s form does not carry %q in its order:\n%s", d.call, form, missed, said)
			}
			for _, scalar := range scalars(envelope.Data) {
				if !strings.Contains(said, scalar) {
					t.Errorf("%s: the %s form does not say %q, which --json does:\n%s", d.call, form, scalar, said)
				}
			}
		}
	}
}
