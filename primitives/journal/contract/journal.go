package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

// value: how an act ended: it did what it was asked, it was refused before it changed anything, or it failed.
type Outcome string

const (
	Done        Outcome = "done"
	RefusedThen Outcome = "refused"
	FailedThen  Outcome = "failed"
)

// value: the closed lists of the journal's wire, which a program hands to what describes its channels.
var Closed = []schema.Closed{schema.WordsOf(Done, RefusedThen, FailedThen)}

// value: one act, as the journal keeps it: when it ended, on this Mac's clock in UTC, the call it was, how it ended,
// and the code of the failure it ended on, empty when it was done.
// invariant: a line holds only words the program declared: the name of a call and the code of a failure. No input,
// no argument and no sentence of a failure is ever kept, so a secret handed to a call never reaches the journal.
type Line struct {
	At      string  `json:"at"`
	Call    string  `json:"call"`
	Outcome Outcome `json:"outcome"`
	Failure string  `json:"failure,omitempty"`
}

// value: how long the journal keeps a line: the newest lines alone past `Keeps`, and none older than `Days`.
const (
	Keeps = 10000
	Days  = 30
)

type ShowInput struct {
	Since string `json:"since" call:"flag" help:"only the lines newer than that: a number then m, h or d, as 30m, 2h or 7d"`
}

// value: the lines kept, the oldest first, and the keys of the lines that no longer read, which are skipped.
type Shown struct {
	Lines   []Line   `json:"lines"`
	Damaged []string `json:"damaged"`
}

type KeptInput struct{}

// value: how long a line is kept, as the journal bounds itself.
type Kept struct {
	Lines int `json:"lines"`
	Days  int `json:"days"`
}

var (
	BadSince = failure.Mode{
		Code:   "journal.bad-since",
		Type:   failure.Refused,
		When:   "how far back is not a number followed by m, h or d",
		Repair: "give --since a duration such as 30m, 2h or 7d",
	}
	Unread = failure.Mode{
		Code:   "journal.unread",
		Type:   failure.Failed,
		When:   "the journal could not be read from the memory of the program",
		Repair: "read the cause above, then ask again once Spwn is open",
	}
)

var Show = call.Declaration[ShowInput, Shown]{
	Name:    "journal.show",
	Summary: "Print what the program did, one line per act, the oldest first.",
	Example: "journal show --since 2h",
	Errors:  []failure.Mode{BadSince, Unread},
	Far:     true,
}

var KeptOf = call.Declaration[KeptInput, Kept]{
	Name:    "journal.kept",
	Summary: "Say how long the journal keeps a line: how many lines, and how many days.",
	Example: "call journal.kept",
}

var outcomes = schema.Enum(
	schema.Word[Outcome]{Value: Done, Says: "it did what it was asked"},
	schema.Word[Outcome]{Value: RefusedThen, Says: "it was refused before it changed anything"},
	schema.Word[Outcome]{Value: FailedThen, Says: "it failed"},
)

// value: a line as the memory keeps it, judged by this description before it is written and when it is read.
var Document = schema.Document[Line]{Kind: "journal-line", Address: "primitives/journal/README.md", Root: schema.Object("a line of the journal", "One act the program did, and how it ended.", func(l *Line, f *schema.Fields) {
	schema.Required(f, "at", &l.At, schema.String(schema.Pattern(`^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$`, "a time in UTC")), "when the act ended", schema.Label)
	schema.Required(f, "call", &l.Call, schema.String(schema.Pattern(`^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$`, "the name of a call")), "the call it was", schema.Label)
	schema.Required(f, "outcome", &l.Outcome, outcomes, "how it ended", schema.Label)
	schema.Optional(f, "failure", &l.Failure, schema.String(schema.Pattern(`^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$`, "the code of a failure")), "the code of the failure it ended on", schema.Label)
})}

// value: the store of the journal in the memory of the program: what only happened once, so a reset never reaches it.
var Lines = record.Declare("journal.lines", record.Kept, Document)
