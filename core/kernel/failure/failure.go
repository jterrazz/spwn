package failure

import "errors"

type Type string

const (
	Refused           Type = "refused"
	NotFound          Type = "not-found"
	NeedsConfirmation Type = "needs-confirmation"
	Failed            Type = "failed"
)

type Exit int

const (
	ExitOK      Exit = 0
	ExitFailure Exit = 1
	ExitUsage   Exit = 2
)

// invariant: the exit code is computed from the type, once, here.
func (t Type) Exit() Exit {
	switch t {
	case Refused, NotFound, NeedsConfirmation:
		return ExitUsage
	default:
		return ExitFailure
	}
}

type Code string

// value: one way a call fails, declared once in its brick's contract: the
// code a program matches, the sentence a person reads, and the repair.
type Mode struct {
	Code   Code
	Type   Type
	When   string
	Repair string
}

func (m Mode) Of(subject string) *Error {
	return &Error{Mode: m, Subject: subject}
}

func (m Mode) Because(subject string, cause error) *Error {
	return &Error{Mode: m, Subject: subject, Cause: cause}
}

type Error struct {
	Mode    Mode
	Subject string
	Cause   error
}

func (e *Error) Error() string {
	text := string(e.Mode.Code)
	if e.Subject != "" {
		text += ": " + e.Subject
	}
	if e.Cause != nil {
		text += ": " + e.Cause.Error()
	}
	return text
}

func (e *Error) Unwrap() error { return e.Cause }

var Unexpected = Mode{
	Code:   "failure.unexpected",
	Type:   Failed,
	When:   "something failed that no declaration names",
	Repair: "run it again, and report the message above if it fails the same way",
}

func From(err error) *Error {
	var e *Error
	if errors.As(err, &e) {
		return e
	}
	return Unexpected.Because("", err)
}
