package gateway

import "context"

// value: one permission of this Mac, as the permissions brick reads it: its name, why it is asked, where it is given,
// how it stands, and whether a part of the work stops without it.
type Permission struct {
	Name, Reason, Place, State string
	Required                   bool
}

// value: what this Mac gives Spwn, read for the needs it raises, and the one call that asks for a permission there.
type Mac interface {
	Permissions(ctx context.Context) ([]Permission, error)
	Ask(ctx context.Context, permission string) (string, error)
}
