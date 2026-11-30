package device

import (
	"context"

	"spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/device/internal/application"
	"spwn.sh/core/engine/device/internal/application/gateway"
	"spwn.sh/core/engine/device/internal/domain"
	"spwn.sh/core/engine/device/internal/infrastructure/absent"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
)

// value: the doors of the brick to this Mac, as whoever composes it hands them: its device key, the sheet that asks
// its owner, and the keychain item that keeps the head of the book.
type (
	Key      = gateway.Key
	Presence = gateway.Presence
	Anchor   = gateway.Anchor
	Clock    = gateway.Clock
	Answer   = gateway.Answer
	Head     = domain.Head
)

const (
	Accepted = gateway.Accepted
	Declined = gateway.Declined
	Absent   = gateway.Absent
)

// value: the store of the book, which the engine hands the memory with every store a brick declares.
var Store = application.Store

// value: what the engine hands the brick: the shelf of its memory, its clock, the families of the calls the program
// answers, and the doors to this Mac; a door left nil is the one of a Mac that reaches none.
type Given struct {
	Shelf    record.Shelf
	Clock    Clock
	Families func() []string
	Key      Key
	Presence Presence
	Anchor   Anchor
}

// value: the brick as the engine holds it: its calls, the question the link asks of every far call, the one it asks
// of a key that says hello, and the door that puts a list of calls behind the book.
type Device struct {
	Calls     []call.Handler
	Admit     func(ctx context.Context, line, channel string) (contract.Row, error)
	Recognize func(ctx context.Context, line string) (contract.Row, error)
	Door      func(handlers []call.Handler) []call.Handler
	// value: what the link asks of the key: this Mac's public line, this Mac's signature of a message, whether a
	// device's key signed one, a device by the name this Mac gave it, and the name of every device of the book.
	Own    func(ctx context.Context) (string, error)
	Sign   func(ctx context.Context, message []byte) (string, []byte, error)
	Proves func(line string, message, signature []byte) bool
	Named  func(ctx context.Context, name string) (contract.Row, error)
	Names  func(ctx context.Context) []string
}

// invariant: the brick is composed whole with no door to this Mac: it then holds no key, keeps no head, asks
// nobody, and pairs no device.
func Compose(given Given) Device {
	devices := application.New(application.Devices{Book: application.OpenBook(given.Shelf), Clock: given.Clock, Families: given.Families, Key: given.Key, Presence: given.Presence, Anchor: given.Anchor})
	if devices.Key == nil {
		devices.Key = absent.Key{}
	}
	if devices.Presence == nil {
		devices.Presence = absent.Presence{}
	}
	if devices.Anchor == nil {
		devices.Anchor = absent.Anchor{}
	}
	if devices.Families == nil {
		devices.Families = func() []string { return nil }
	}
	return Device{
		Calls: []call.Handler{
			call.Bind(contract.List, devices.List),
			call.Bind(contract.Show, devices.Show),
			call.Bind(contract.Pair, devices.Pair),
			call.Bind(contract.Forget, devices.Forget),
		},
		Admit:     devices.Admit,
		Recognize: devices.Recognize,
		Door:      devices.Door,
		Own:       devices.Own,
		Sign:      devices.Sign,
		Proves:    domain.Proves,
		Named:     devices.Named,
		Names:     devices.Names,
	}
}
