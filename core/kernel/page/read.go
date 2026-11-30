package page

import "encoding/json"

// value: what the reading of a page is, at one moment, of a closed list of five: each says its state first, with the
// facts that were given and no sentence of its own.
type Read interface {
	json.Marshaler
	state() string
}

type (
	// value: who was asked has not answered after that many seconds; the last document it gave is kept, when there
	// was one.
	Unanswered struct {
		After    int       `json:"after"`
		Document *Document `json:"document,omitempty"`
		Remedy   Button    `json:"remedy,omitempty"`
	}
	// value: the document, when it was read, and whether it is one kept from before that could not be read again.
	Answered struct {
		At       string   `json:"at,omitempty"`
		Document Document `json:"document"`
		Kept     bool     `json:"kept"`
	}
	// value: the page was refused: the code of the failure when one was declared, and its sentence.
	Refusal struct {
		Marked string `json:"marked,omitempty"`
		Why    string `json:"why,omitempty"`
	}
	// value: no part of this build gives a page of that name.
	Absent  struct{}
	Loading struct{}
)

func (Unanswered) state() string { return "unanswered" }
func (Answered) state() string   { return "read" }
func (Refusal) state() string    { return "unread" }
func (Absent) state() string     { return "absent" }
func (Loading) state() string    { return "loading" }

// value: what a call a button asked became, of two: done, with what it says, or refused, with why.
type Outcome interface {
	json.Marshaler
	outcome() string
}

type (
	Done struct {
		Opens string `json:"opens,omitempty"`
		Says  string `json:"says"`
	}
	Refused struct {
		Why string `json:"why"`
	}
)

func (Done) outcome() string    { return "done" }
func (Refused) outcome() string { return "refused" }

// invariant: a state is written after the fields of its value, under the key `state`: what reads a reading or an
// outcome tells one from another by that word alone.
func stated(state string, fields any) ([]byte, error) {
	raw, err := json.Marshal(fields)
	if err != nil {
		return nil, err
	}
	if len(raw) <= 2 {
		return []byte(`{"state":"` + state + `"}`), nil
	}
	return append(raw[:len(raw)-1], []byte(`,"state":"`+state+`"}`)...), nil
}

func (v Unanswered) MarshalJSON() ([]byte, error) {
	type fields Unanswered
	return stated(v.state(), fields(v))
}

func (v Answered) MarshalJSON() ([]byte, error) {
	type fields Answered
	return stated(v.state(), fields(v))
}

func (v Refusal) MarshalJSON() ([]byte, error) {
	type fields Refusal
	return stated(v.state(), fields(v))
}

func (v Absent) MarshalJSON() ([]byte, error) {
	type fields Absent
	return stated(v.state(), fields(v))
}

func (v Loading) MarshalJSON() ([]byte, error) {
	type fields Loading
	return stated(v.state(), fields(v))
}

func (v Done) MarshalJSON() ([]byte, error) {
	type fields Done
	return stated(v.outcome(), fields(v))
}

func (v Refused) MarshalJSON() ([]byte, error) {
	type fields Refused
	return stated(v.outcome(), fields(v))
}
