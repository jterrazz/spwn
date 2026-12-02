package gateway

import "context"

// value: the way to one far Mac, as whoever dials it hands it: the challenge its door draws for the next hello, that
// hello answered with its own, and one frame answered. The transport proves the key this Mac dialed is the one that
// answers; nothing it carries says who asks.
type Transport interface {
	Challenge(ctx context.Context) ([]byte, error)
	Greet(ctx context.Context, greeting []byte) ([]byte, error)
	Send(ctx context.Context, frame []byte) ([]byte, error)
}
