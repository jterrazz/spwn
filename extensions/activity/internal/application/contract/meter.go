package contract

import (
	"context"

	"spwn.sh/core/extension"
)

// value: what measures a machine at work, whatever its system.
type Meter interface {
	// invariant: the share of its processors the machine keeps busy, in whole percent; a machine that does not say
	// it is an error, never a zero.
	Busy(ctx context.Context, machine extension.Machine) (int, error)
}
