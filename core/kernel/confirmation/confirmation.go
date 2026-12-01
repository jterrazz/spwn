package confirmation

import (
	"context"

	"spwn.sh/core/kernel/failure"
)

// value: what a call is about to destroy, as the words a person reads before saying yes.
type Action struct {
	Consequence string
}

var (
	Needed = failure.Mode{
		Code:   "confirmation.needed",
		Type:   failure.NeedsConfirmation,
		When:   "the call destroys what is named above, and nothing confirmed it",
		Repair: "read what is lost, then run it again with --yes",
	}
	NameNeeded = failure.Mode{
		Code:   "confirmation.name-needed",
		Type:   failure.NeedsConfirmation,
		When:   "the call destroys what is named above, and its name was not typed again to confirm it",
		Repair: "read what is lost, then run it again with --confirm and that name",
	}
	WordNeeded = failure.Mode{
		Code:   "confirmation.word-needed",
		Type:   failure.NeedsConfirmation,
		When:   "the call destroys or opens what is named above, and its word was not typed after --confirm",
		Repair: "read what is lost, then run it again with --confirm and the word its usage writes after it",
	}
	Mismatch = failure.Mode{
		Code:   "confirmation.mismatch",
		Type:   failure.Refused,
		When:   "the name typed after --confirm is not the one the command acts on, so nothing ran",
		Repair: "type after --confirm the very name the command acts on",
	}
)

type given struct{}

// invariant: the word is given by the surface a person or an agent speaks through, never by a brick.
func Given(ctx context.Context) context.Context {
	return context.WithValue(ctx, given{}, true)
}

func IsGiven(ctx context.Context) bool {
	return ctx.Value(given{}) == true
}

type named struct{}

// invariant: a name typed again after `--confirm`, and matched against what the call destroys by the process that
// holds the call, gives the word too; a yes never gives this one. The name is kept, for a call asked of another
// process carries the name typed and never the match: that process matches it again.
func Named(ctx context.Context, name string) context.Context {
	return context.WithValue(Given(ctx), named{}, name)
}

func IsNamed(ctx context.Context) bool {
	_, matched := ctx.Value(named{}).(string)
	return matched
}

func NamedOf(ctx context.Context) string {
	name, _ := ctx.Value(named{}).(string)
	return name
}

type typed struct{}

// invariant: a name typed after `--confirm` for a call on This Mac, which the surface cannot match since it does not
// know This Mac's name, is carried as typed and gives no word: the core that opens This Mac matches it, and gives the
// word by `Named` alone when it is This Mac's name.
func Typed(ctx context.Context, name string) context.Context {
	return context.WithValue(ctx, typed{}, name)
}

func TypedOf(ctx context.Context) string {
	name, _ := ctx.Value(typed{}).(string)
	return name
}
