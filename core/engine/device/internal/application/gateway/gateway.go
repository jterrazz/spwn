package gateway

import (
	"context"
	"time"

	"spwn.sh/core/engine/device/internal/domain"
)

// value: this Mac's device key, as its Secure Enclave holds it: the public line, and a signature of the SHA-256 of
// a message, in ASN.1. The private half never leaves it. A Mac with no device key answers `device.no-key`.
type Key interface {
	Public(ctx context.Context) (line string, err error)
	Sign(ctx context.Context, message []byte) (signature []byte, err error)
}

// value: what the owner answered at this Mac when asked to let a device in.
type Answer int

const (
	Accepted Answer = iota
	Declined
	Absent
)

// value: the one way to ask the owner at this Mac, every time, never riding an earlier answer: the reason says the
// device by its name and its key's fingerprint.
type Presence interface {
	Ask(ctx context.Context, reason string) Answer
}

// value: where the head of the book is kept, apart from the book: the login keychain, an item of its own and never
// a secret of the vault. A locked keychain is an error, never no head.
type Anchor interface {
	Read(ctx context.Context) (head domain.Head, kept bool, err error)
	Write(ctx context.Context, head domain.Head) error
}

type Clock interface {
	Now() time.Time
}
