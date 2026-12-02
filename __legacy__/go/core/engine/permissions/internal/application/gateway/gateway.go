package gateway

import "context"

// value: what the window of Spwn Next told the engine of the permissions macOS charges it with, each by its name in
// one word. A permission it said nothing of is absent.
type Told interface {
	Told(ctx context.Context) (map[string]string, error)
}

// value: the settings of this Mac, which open on one pane and give nothing.
type Settings interface {
	Open(ctx context.Context, pane string) error
}
