package gateway

import (
	"context"
	"time"

	"spwn.sh/core/kernel/secret"
)

// value: this Mac's keychain, where the vault keeps each value under an item of its own, named by the program's own
// service and the item's name alone. A locked keychain is an error, never an empty item, to Keep and Open; it still
// lets an item go, as macOS deletes from a locked keychain. Forget takes away every item
// of the program's service together, those the book names and any other, says how many, and reaches no item of
// another service.
type Keychain interface {
	Keep(ctx context.Context, item string, value secret.Value) error
	Open(ctx context.Context, item string) (secret.Value, error)
	Drop(ctx context.Context, item string) error
	Forget(ctx context.Context) (int, error)
}

// value: the field this Mac shows its owner to type a value in, hidden as it is typed; the reason says the secret by
// its name. A value never comes from a call's input, so it is in no argument, no frame and no log.
type Field interface {
	Typed(ctx context.Context, reason string) (secret.Value, error)
}

// value: this Mac's own sign-in to a service, as the service's own tool keeps it, read with nothing asked.
type SignIns interface {
	Token(ctx context.Context, service string) (secret.Value, error)
}

// value: what the owner answered at this Mac when asked to give a machine the use of a secret.
type Answer int

const (
	Accepted Answer = iota
	Declined
	Absent
)

// value: the one way to ask the owner at this Mac, every time, never riding an earlier answer.
type Presence interface {
	Ask(ctx context.Context, reason string) Answer
}

type Clock interface {
	Now() time.Time
}
