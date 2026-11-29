package permissions

type State string

// value: how macOS stands with one permission, a consent macOS gives Spwn,
// which Spwn can ask for and read but never give itself (ADR-105).
const (
	// value: macOS lets Spwn do it.
	Approved State = "approved"
	// value: macOS refuses it, and only System Settings changes that now.
	Refused State = "refused"
	// value: a refusal that is not yet macOS's verdict.
	Checking State = "checking"
	// value: macOS has not been asked yet, so it would still ask the owner.
	NotAsked State = "not-asked"
	// value: macOS cannot ask the owner where this engine runs.
	CannotAskHere State = "cannot-ask-here"
	// value: a read that cannot tell: off a Mac, or one that did not end.
	Unknown State = "unknown"
)

func (State) Enum() []string {
	return []string{string(Approved), string(Refused), string(Checking), string(NotAsked), string(CannotAskHere), string(Unknown)}
}

func (s State) Word() string {
	switch s {
	case Approved:
		return "approved"
	case Refused:
		return "refused"
	case Checking:
		return "checking"
	case NotAsked:
		return "not asked"
	case CannotAskHere:
		return "cannot ask here"
	case Unknown:
		return "unknown"
	}
	return string(s)
}

func (s State) Missing() bool {
	// invariant: a permission is missing once macOS's answer is no, or can
	// never be yes here: a checking read is no verdict yet, one never asked
	// may still be given, and a read that cannot tell claims nothing either
	// way.
	return s == Refused || s == CannotAskHere
}

type Read struct {
	ID    ID    `json:"id"`
	State State `json:"state"`
}

// invariant: what an engine could tell of its Mac's permissions, in the
// table's order; a permission it holds no read of is unknown, never
// approved.

type Reads []Read

func (r Reads) Of(id ID) State {
	for _, read := range r {
		if read.ID == id {
			return read.State
		}
	}
	return Unknown
}

func ReadsOf(states map[ID]State) Reads {
	var out Reads
	for _, name := range ID("").Enum() {
		if s, ok := states[ID(name)]; ok && s != Unknown && s != "" {
			out = append(out, Read{ID: ID(name), State: s})
		}
	}
	return out
}
