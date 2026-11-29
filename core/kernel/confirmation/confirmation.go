package confirmation

import (
	"context"

	"spwn.sh/core/kernel/failure"
)

// value: what a call is about to destroy, as the words a person reads before saying yes.
type Action struct {
	Consequence string
}

var Needed = failure.Mode{
	Code:   "confirmation.needed",
	Type:   failure.NeedsConfirmation,
	When:   "the call destroys what is named above, and nothing confirmed it",
	Repair: "read what is lost, then run it again with --yes",
}

type given struct{}

// invariant: the word is given by the surface a person or an agent speaks through, never by a brick.
func Given(ctx context.Context) context.Context {
	return context.WithValue(ctx, given{}, true)
}

func IsGiven(ctx context.Context) bool {
	return ctx.Value(given{}) == true
}
