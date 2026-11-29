package terminal

import (
	"fmt"
	"io"

	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/presentation/ui"
)

// value: the output drawn for whoever reads each stream: answers on one, refusals on the other. A document is drawn
// by the presenter its call has; one with none yet is written as the data it is, and no drawing is invented for it.
// The words the command line says by itself are the sentences of `messages.yaml`, by their id.
type Drawn struct {
	Out, Err          io.Writer
	Answers, Refusals Reader
	Present           func(call string, document any) (ui.View, bool)
	Data              gateway.Output
	Said              map[string]gateway.Message
	seen              int
}

// invariant: a watch draws its whole document again at each change, a blank line between two.
func (d *Drawn) Answer(a gateway.Answer) {
	if a.Call == "" {
		fmt.Fprint(d.Out, a.Words)
		return
	}
	if d.seen++; d.seen > 1 {
		fmt.Fprintln(d.Out)
	}
	view, drawn := d.Present(a.Call, a.Document)
	if !drawn {
		d.Data.Answer(a)
		return
	}
	fmt.Fprint(d.Out, Write(d.Answers, view))
}

// invariant: a refusal is told by its sentence, then what it is about, then why, then its repair: a person never
// reads a code, which `--json` alone carries.
func (d *Drawn) Refuse(r gateway.Refusal) {
	fmt.Fprint(d.Err, Write(d.Refusals, ui.View{Blocks: []ui.Block{ui.Refusal{Says: sentence(r), Leads: d.Said["repair"].Says, Repair: r.Repair}}}))
}

// value: the sentence of a refusal, then what it is about, then why: a cause that is a refusal itself is told by its
// own sentence, and never by its code.
func sentence(r gateway.Refusal) string {
	said := r.When
	if r.Subject != "" {
		said += ": " + r.Subject
	}
	switch {
	case r.Because != nil:
		said += ": " + sentence(*r.Because)
	case r.Cause != "":
		said += ": " + r.Cause
	}
	return said
}
