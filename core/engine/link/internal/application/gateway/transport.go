package gateway

import "context"

// value: the way to one far Mac, as whoever dials it hands it: its hello answered to this Mac's, and one frame
// answered. The transport proves the key this Mac dialed is the one that answers; nothing it carries says who asks.
type Transport interface {
	Greet(ctx context.Context, hello []byte) ([]byte, error)
	Send(ctx context.Context, frame []byte) ([]byte, error)
}
