package gateway

import "context"

// value: this Mac's keychain as an uninstall sees it: every item kept there under one service, the program's own,
// taken away together, and how many were. A service that holds no item answers none; a keychain that cannot be
// reached, or locked, is an error.
type Keychain interface {
	Forget(ctx context.Context, service string) (int, error)
}
