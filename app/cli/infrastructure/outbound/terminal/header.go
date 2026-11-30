package terminal

import (
	"fmt"
	"io"
	"strings"
	"time"

	"spwn.sh/app/cli/application/gateway"
	"spwn.sh/app/cli/presentation/ui"
)

// value: the slots of the header that stand for the machine, the hour it was chosen at, and its name before a rename.
const (
	machineSlot = "{machine}"
	atSlot      = "{at}"
	beforeSlot  = "{before}"
)

// value: the header said on the stream of refusals, so the answers stay what they are without `use`: its sentence
// for a person and the one for a pipe, by their id in `messages.yaml`.
type Header struct {
	Err    io.Writer
	Reader Reader
	Said   map[string]gateway.Message
}

// invariant: a person reads the header in the accent, the hour on this Mac's clock, then one empty line; a pipe reads
// its one plain line.
func (h Header) Working(machine string, since time.Time) {
	if h.Reader == Person {
		said := strings.NewReplacer(machineSlot, machine, atSlot, since.Local().Format("15:04")).Replace(h.Said["working-on"].Says)
		fmt.Fprint(h.Err, escapes[ui.Accent]+said+reset+"\n\n")
		return
	}
	fmt.Fprintln(h.Err, strings.ReplaceAll(h.Said["working-on-plain"].Says, machineSlot, machine))
}

// invariant: the rename is said in one line before the header, in the accent for a person, plain for a pipe.
func (h Header) Renamed(before, machine string) {
	said := strings.NewReplacer(beforeSlot, before, machineSlot, machine).Replace(h.Said["use-renamed"].Says)
	if h.Reader == Person {
		fmt.Fprintln(h.Err, escapes[ui.Accent]+said+reset)
		return
	}
	fmt.Fprintln(h.Err, said)
}
