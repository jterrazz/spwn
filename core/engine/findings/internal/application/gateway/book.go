package gateway

import "context"

// value: one device this Mac lets in, as its book lists it: the name this Mac gave it and its key's fingerprint.
type Device struct {
	Name, Fingerprint string
}

// value: the book of the devices this Mac lets in, read for the name of a key that tried what is not its own.
type Book interface {
	Devices(ctx context.Context) ([]Device, error)
}
