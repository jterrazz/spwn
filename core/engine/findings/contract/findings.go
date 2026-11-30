package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

type NoInput struct{}

// value: what `needs list` is asked: every need, the cleared ones too, when `--all` is given; the needs of one
// machine alone when `--on` names it.
type ListInput struct {
	Machine string `json:"machine" call:"on" help:"the machine whose needs are listed, a machine of this Mac or <mac>/<machine>; every machine when it is left out"`
	All     string `json:"all" call:"switch" help:"list the needs cleared at this Mac too"`
}

// value: the need asked for, by the id `needs list` gives it, among the needs of the machine `--on` names.
type NeedInput struct {
	Machine string `json:"machine" call:"on" help:"the machine the need is about, a machine of this Mac or <mac>/<machine>; any machine when it is left out"`
	ID      string `json:"id" call:"argument" help:"the need, by the id needs list gives it"`
}

// value: the need cleared, by the id `needs list` gives it; a clear is this Mac's own, on no other machine.
type ClearInput struct {
	ID string `json:"id" call:"argument" help:"the need, by the id needs list gives it"`
}

// value: the call that fixes a need on this Mac: its name, as the command line names it, and its inputs by name.
type Fix struct {
	Call      string            `json:"call"`
	Arguments map[string]string `json:"arguments"`
}

// value: one thing that needs the owner: its id, the Mac that read it, the machine it is about, the check that found
// it, its tone, what it says and the repair in words, and the call that fixes it, which only a need this Mac read can
// carry; and whether the check could not be read at all.
type Need struct {
	ID      string `json:"id"`
	From    string `json:"from"`
	Machine string `json:"machine"`
	Check   string `json:"check"`
	// value: `bad` for what stops a part of the work now, `warn` for the rest, and never another word.
	Tone   string `json:"tone"`
	Says   string `json:"says"`
	Repair string `json:"repair"`
	Fix    *Fix   `json:"fix,omitempty"`
	Unread bool   `json:"unread"`
	// value: the owner cleared it at this Mac: it is listed only when every need is asked for.
	Cleared bool `json:"cleared"`
}

// value: a need cleared: its id, which leaves the list until it says something else.
type Cleared struct {
	Need string `json:"need"`
}

// value: a clear as the memory keeps it, under the id of the need: what the need said when the owner cleared it, and
// the Mac that read it, the machine it is about and the check that found it, which its id is drawn from with what it
// says; a clear kept before a clear named them names none.
type Clearance struct {
	Says    string `json:"says"`
	From    string `json:"from,omitempty"`
	Machine string `json:"machine,omitempty"`
	Check   string `json:"check,omitempty"`
}

var ClearanceDocument = schema.Document[Clearance]{
	Kind:    "clearance",
	Address: "core/engine/findings/README.md",
	Root: schema.Object("a clear", "One need the owner cleared at this Mac, kept under its id.", func(c *Clearance, f *schema.Fields) {
		schema.Required(f, "says", &c.Says, schema.String(), "what the need said when it was cleared", schema.Label)
		schema.Optional(f, "from", &c.From, schema.String(schema.NonEmpty()), "the Mac that read the need; none in a clear kept before a clear named it", schema.Label)
		schema.Optional(f, "machine", &c.Machine, schema.String(schema.NonEmpty()), "the machine the need is about, which a rename of it carries the clear to; none in a clear kept before a clear named it", schema.Label)
		schema.Optional(f, "check", &c.Check, schema.String(schema.NonEmpty()), "the check that found the need; none in a clear kept before a clear named it", schema.Label)
	}),
}

// value: how many needs one machine has, in the order the machines are listed.
type Count struct {
	Machine string `json:"machine"`
	Needs   int    `json:"needs"`
}

type Needs struct {
	Needs  []Need  `json:"needs"`
	Counts []Count `json:"counts"`
}

// value: a need fixed: the call that ran, and what it answered in words.
type Fixed struct {
	Need string `json:"need"`
	Call string `json:"call"`
	Says string `json:"says"`
}

// value: what a device tried at this Mac as the memory keeps it, one record per key by its fingerprint: how many
// frames it sent that named a call answered here alone.
type Tried struct {
	Frames string
}

var TriedDocument = schema.Document[Tried]{
	Kind:    "tried",
	Address: "core/engine/findings/README.md",
	Root: schema.Object("what a device tried", "How many frames one device sent this Mac that named a call answered here alone.", func(t *Tried, f *schema.Fields) {
		schema.Required(f, "frames", &t.Frames, schema.String(schema.Pattern(`^[1-9][0-9]{0,17}$`, "a whole number, one or more")), "the frames it sent that named a call answered here alone", schema.Label)
	}),
}

var (
	NoMachine = failure.Mode{
		Code:   "findings.no-machine",
		Type:   failure.NotFound,
		When:   "neither this Mac nor a Mac that reports here has a machine of that name",
		Repair: "run `machines list` to read the names, or `devices list` for the Macs",
	}
	Unread = failure.Mode{
		Code:   "findings.fleet-unread",
		Type:   failure.Failed,
		When:   "the machines could not be listed, so what they need could not be read",
		Repair: "run `machines list` to read why, then list what needs you again",
	}
	NoNeed = failure.Mode{
		Code:   "findings.no-need",
		Type:   failure.NotFound,
		When:   "nothing needs the owner under that id now",
		Repair: "run `needs list` to read the ids of what needs you",
	}
	Far = failure.Mode{
		Code:   "findings.far",
		Type:   failure.Refused,
		When:   "the need was read on another Mac, and nothing of it runs on this one",
		Repair: "fix it on the Mac the need names as `from`",
	}
	ByHand = failure.Mode{
		Code:   "findings.by-hand",
		Type:   failure.Refused,
		When:   "the need has no call that fixes it: its repair is said in words",
		Repair: "do what the need's repair says, then list what needs you again",
	}
)

var List = call.Declaration[ListInput, Needs]{
	Name:    "needs.list",
	Summary: "List what needs the owner on every machine that is there, or on the one --on names, ranked, and counted per machine; a need cleared at this Mac is listed with --all alone.",
	Example: "needs list --on dev",
	Errors:  []failure.Mode{NoMachine, Unread},
	Far:     true,
}

var Show = call.Declaration[NeedInput, Need]{
	Name:    "needs.show",
	Summary: "Show one thing that needs the owner: where it was read, what it says and how it is fixed.",
	Example: "needs show 3f2a9c1e",
	Errors:  []failure.Mode{NoMachine, Unread, NoNeed},
	Far:     true,
}

var Fixing = call.Declaration[NeedInput, Fixed]{
	Name:    "needs.fix",
	Summary: "Fix one thing that needs the owner on this Mac, by the call it carries; a need read on another Mac is refused.",
	Example: "needs fix 3f2a9c1e",
	Errors:  []failure.Mode{NoMachine, Unread, NoNeed, Far, ByHand},
}

var Clear = call.Declaration[ClearInput, Cleared]{
	Name:    "needs.clear",
	Summary: "Clear one thing that needs the owner from the list, at this Mac alone, until it says something else.",
	Example: "needs clear 3f2a9c1e",
	Errors:  []failure.Mode{Unread, NoNeed},
}
