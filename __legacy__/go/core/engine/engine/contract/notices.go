package contract

import "spwn.sh/core/kernel/call"

// value: what the engine tells the owner of: an act that ran long and ended, a need that was not there before, or a
// paired Mac he asked to be told of that answers again.
type Kind string

const (
	ActEnded   Kind = "act-ended"
	NewNeed    Kind = "need"
	MacAnswers Kind = "mac-answers"
)

// value: one thing the engine tells the owner, in the words a notification of the Mac shows: its kind, a title and
// one line. The engine writes every word; the app that posts it judges none.
type Notice struct {
	Kind  Kind   `json:"kind"`
	Title string `json:"title"`
	Body  string `json:"body"`
}

var NoticesOf = call.Declaration[NoInput, Notice]{
	Name:    "engine.notices",
	Summary: "Watch what Spwn tells you: each long act as it ends, and each need as it appears, in the words a notification shows.",
	Example: "call engine.notices",
}
